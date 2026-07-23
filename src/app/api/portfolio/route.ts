import { NextResponse } from 'next/server';
import { db, schema } from '@/db';
import { getQuotes, getDailyCloses } from '@/lib/market';
import { buildTimeline, buildPositions } from '@/lib/portfolio';
import type { Transaction, Split, PriceSeries } from '@/lib/portfolio';

export const dynamic = 'force-dynamic';

const RANGES: Record<string, number> = {
  '1M': 30, '3M': 90, '6M': 182, '1Y': 365, 'ALL': 0,
};

/**
 * One endpoint that returns everything the dashboard needs: the value
 * timeline, current positions, and totals. Splitting these across three
 * routes would triple the provider calls for no benefit.
 */
export async function GET(request: Request) {
  const range = new URL(request.url).searchParams.get('range') ?? '1Y';

  const [txRows, splitRows] = await Promise.all([
    db.select().from(schema.transactions),
    db.select().from(schema.splits),
  ]);

  if (txRows.length === 0) {
    return NextResponse.json({ timeline: [], positions: [], totals: null });
  }

  const transactions: Transaction[] = txRows.map((t) => ({
    symbol: t.symbol,
    date: t.tradeDate,
    side: t.side,
    shares: Number(t.shares),
    price: Number(t.price),
    fees: Number(t.fees),
  }));

  const splits: Split[] = splitRows.map((s) => ({
    symbol: s.symbol,
    date: s.exDate,
    ratio: Number(s.ratio),
  }));

  const symbols = [...new Set(transactions.map((t) => t.symbol))];
  const firstTrade = transactions
    .map((t) => t.date)
    .sort((a, b) => a.localeCompare(b))[0];

  const end = new Date().toISOString().slice(0, 10);
  const days = RANGES[range] ?? 365;
  const windowStart =
    days === 0
      ? firstTrade
      : new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

  // Never start the chart before you owned anything — a flat zero run at the
  // left edge just wastes horizontal space.
  const start = windowStart < firstTrade ? firstTrade : windowStart;

  const [quoteList, ...series] = await Promise.all([
    getQuotes(symbols),
    ...symbols.map(async (symbol): Promise<PriceSeries> => ({
      symbol,
      closes: await getDailyCloses(symbol, firstTrade, end),
    })),
  ]);

  const quotes = Object.fromEntries(quoteList.map((q) => [q.symbol, q.price]));

  const timeline = buildTimeline(transactions, series, { start, end }, splits);
  const positions = buildPositions(transactions, quotes, splits);

  const value = positions.reduce((s, p) => s + p.marketValue, 0);
  const cost = positions.reduce((s, p) => s + p.costBasis, 0);
  const realized = positions.reduce((s, p) => s + p.realized, 0);
  const dayChange = positions.reduce((s, p) => {
    const q = quoteList.find((x) => x.symbol === p.symbol);
    return s + (q ? q.change * p.shares : 0);
  }, 0);

  return NextResponse.json({
    timeline,
    positions,
    quotes: quoteList,
    totals: {
      value,
      cost,
      unrealized: value - cost,
      realized,
      returnPct: cost > 0 ? (value - cost) / cost : null,
      dayChange,
      dayChangePct: value - dayChange > 0 ? dayChange / (value - dayChange) : 0,
    },
  });
}
