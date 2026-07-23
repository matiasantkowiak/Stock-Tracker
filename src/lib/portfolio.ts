/**
 * Portfolio reconstruction.
 *
 * Everything here is a pure function of (transactions, price history).
 * No network, no database, no dates from the system clock — which is what
 * makes it testable, and why the tricky bits live here instead of in a route.
 *
 * The core idea: you never store "current positions". You store what you did
 * (transactions) and you replay it against historical closes to get any day.
 */

export type Side = 'buy' | 'sell';

export interface Transaction {
  symbol: string;
  /** ISO date, YYYY-MM-DD. The day the trade settled, not a timestamp. */
  date: string;
  /** Always positive. `side` carries the direction. */
  shares: number;
  /** Price per share, in the account currency. */
  price: number;
  side: Side;
  /** Commission etc. Added to cost on buys, subtracted from proceeds on sells. */
  fees?: number;
}

/** A corporate action. ratio 4 means a 4-for-1 split: 1 old share becomes 4. */
export interface Split {
  symbol: string;
  /** Ex-date. Transactions strictly BEFORE this date get adjusted. */
  date: string;
  ratio: number;
}

/** Daily closes for one symbol, ascending by date. */
export interface PriceSeries {
  symbol: string;
  closes: Array<{ date: string; close: number }>;
}

export interface DayPoint {
  date: string;
  /** Market value of everything held that day. */
  value: number;
  /** Net cash you've put in as of that day. Your break-even line. */
  basis: number;
  /** value - basis. Positive means you're up. */
  profit: number;
  /** profit / basis. Null when basis is 0 (nothing invested yet). */
  returnPct: number | null;
}

export interface Position {
  symbol: string;
  shares: number;
  /** Average price paid per share currently held. */
  avgCost: number;
  /** shares * avgCost */
  costBasis: number;
  lastPrice: number;
  marketValue: number;
  profit: number;
  returnPct: number | null;
  /** Realized P&L from shares already sold. */
  realized: number;
}

const DAY_MS = 86_400_000;

function toUTC(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function fromUTC(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Every calendar day in [start, end] inclusive.
 *
 * We deliberately walk calendar days, not trading days. Weekends and holidays
 * have no close, so they inherit the previous close (see forwardFill). A chart
 * that skips them produces gaps that look like the market vanished, and makes
 * "value on 2026-07-04" unanswerable.
 */
export function calendarRange(start: string, end: string): string[] {
  const out: string[] = [];
  for (let t = toUTC(start); t <= toUTC(end); t += DAY_MS) out.push(fromUTC(t));
  return out;
}

/**
 * Turn a sparse close series into a lookup that answers "price on ANY date".
 *
 * Non-trading days carry the last known close forward. Dates before the
 * series begins return undefined — we don't invent prices we never had.
 */
export function forwardFill(
  series: PriceSeries,
  dates: string[],
): Map<string, number> {
  const byDate = new Map(series.closes.map((c) => [c.date, c.close]));
  const filled = new Map<string, number>();
  let last: number | undefined;

  for (const date of dates) {
    const close = byDate.get(date);
    if (close !== undefined) last = close;
    if (last !== undefined) filled.set(date, last);
  }
  return filled;
}

/**
 * Restate pre-split transactions in post-split terms.
 *
 * If you bought 10 shares at $600 and it 4-for-1'd, you hold 40 at $150.
 * Skip this and every backdated position you own reports a nonsense return.
 * Splits are applied oldest-first so multiple splits compound correctly.
 */
export function applySplits(
  transactions: Transaction[],
  splits: Split[],
): Transaction[] {
  const ordered = [...splits].sort((a, b) => a.date.localeCompare(b.date));

  return transactions.map((tx) => {
    let shares = tx.shares;
    let price = tx.price;

    for (const split of ordered) {
      if (split.symbol !== tx.symbol) continue;
      if (tx.date >= split.date) continue; // already in post-split terms
      shares *= split.ratio;
      price /= split.ratio;
    }
    return { ...tx, shares, price };
  });
}

/**
 * Running share count and net invested cash for one symbol, day by day.
 *
 * Basis here is *net cash in*: what you paid, less what you took back out.
 * That makes the basis line on the chart answer "how much of my own money is
 * currently in this?" — which is the question the line is there to answer.
 */
function replaySymbol(
  transactions: Transaction[],
  dates: string[],
): { shares: Map<string, number>; cash: Map<string, number> } {
  const byDate = new Map<string, Transaction[]>();
  for (const tx of transactions) {
    const bucket = byDate.get(tx.date);
    if (bucket) bucket.push(tx);
    else byDate.set(tx.date, [tx]);
  }

  const shares = new Map<string, number>();
  const cash = new Map<string, number>();
  let runningShares = 0;
  let runningCash = 0;

  for (const date of dates) {
    for (const tx of byDate.get(date) ?? []) {
      const fees = tx.fees ?? 0;
      if (tx.side === 'buy') {
        runningShares += tx.shares;
        runningCash += tx.shares * tx.price + fees;
      } else {
        runningShares -= tx.shares;
        runningCash -= tx.shares * tx.price - fees;
      }
    }
    // Floating point: 0.1 + 0.2 style drift accumulates over hundreds of rows.
    shares.set(date, Math.abs(runningShares) < 1e-9 ? 0 : runningShares);
    cash.set(date, runningCash);
  }
  return { shares, cash };
}

/**
 * The whole portfolio, valued on every day in the range.
 *
 * A symbol contributes nothing on days before its price series starts, so a
 * missing backfill shows up as a flat stretch rather than a crash to zero.
 */
export function buildTimeline(
  transactions: Transaction[],
  prices: PriceSeries[],
  range: { start: string; end: string },
  splits: Split[] = [],
): DayPoint[] {
  const adjusted = applySplits(transactions, splits);
  const dates = calendarRange(range.start, range.end);
  const symbols = [...new Set(adjusted.map((t) => t.symbol))];

  const priceBySymbol = new Map(
    prices.map((p) => [p.symbol, forwardFill(p, dates)]),
  );

  const replayed = new Map(
    symbols.map((symbol) => [
      symbol,
      replaySymbol(
        adjusted.filter((t) => t.symbol === symbol),
        dates,
      ),
    ]),
  );

  return dates.map((date) => {
    let value = 0;
    let basis = 0;

    for (const symbol of symbols) {
      const { shares, cash } = replayed.get(symbol)!;
      const held = shares.get(date) ?? 0;
      basis += cash.get(date) ?? 0;

      if (held === 0) continue;
      const price = priceBySymbol.get(symbol)?.get(date);
      if (price === undefined) continue; // no data yet for this symbol
      value += held * price;
    }

    const profit = value - basis;
    return {
      date,
      value: round(value),
      basis: round(basis),
      profit: round(profit),
      returnPct: basis > 0 ? profit / basis : null,
    };
  });
}

/**
 * Current positions with average cost and realized/unrealized split.
 *
 * Average cost, not FIFO lots. FIFO matters for taxes; average cost is what
 * you want on a dashboard, and it's what brokerages show by default.
 */
export function buildPositions(
  transactions: Transaction[],
  quotes: Record<string, number>,
  splits: Split[] = [],
): Position[] {
  const adjusted = applySplits(transactions, splits);
  const symbols = [...new Set(adjusted.map((t) => t.symbol))];

  return symbols
    .map((symbol) => {
      const rows = adjusted
        .filter((t) => t.symbol === symbol)
        .sort((a, b) => a.date.localeCompare(b.date));

      let shares = 0;
      let cost = 0; // total cost of shares still held
      let realized = 0;

      for (const tx of rows) {
        const fees = tx.fees ?? 0;
        if (tx.side === 'buy') {
          shares += tx.shares;
          cost += tx.shares * tx.price + fees;
        } else {
          // Selling retires cost at the current average, and books the rest.
          const avg = shares > 0 ? cost / shares : 0;
          const sold = Math.min(tx.shares, shares);
          realized += sold * (tx.price - avg) - fees;
          shares -= sold;
          cost -= sold * avg;
        }
      }

      if (Math.abs(shares) < 1e-9) shares = 0;
      const lastPrice = quotes[symbol] ?? 0;
      const marketValue = shares * lastPrice;
      const profit = marketValue - cost;

      return {
        symbol,
        shares: round(shares, 6),
        avgCost: shares > 0 ? round(cost / shares) : 0,
        costBasis: round(cost),
        lastPrice: round(lastPrice),
        marketValue: round(marketValue),
        profit: round(profit),
        returnPct: cost > 0 ? profit / cost : null,
        realized: round(realized),
      };
    })
    .filter((p) => p.shares > 0 || p.realized !== 0)
    .sort((a, b) => b.marketValue - a.marketValue);
}

function round(n: number, dp = 2): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}
