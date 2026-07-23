/**
 * Market data adapter.
 *
 * Every provider call goes through this file so that swapping Twelve Data for
 * Finnhub, Alpaca, or a paid tier later means editing one module instead of
 * hunting through components.
 *
 * This runs SERVER-SIDE ONLY. The API key must never reach the browser, and
 * calling the provider from client code would fail CORS anyway.
 */

import 'server-only';

const BASE = 'https://api.twelvedata.com';

function apiKey(): string {
  const key = process.env.TWELVE_DATA_API_KEY;
  if (!key) throw new Error('TWELVE_DATA_API_KEY is not set.');
  return key;
}

export interface Quote {
  symbol: string;
  price: number;
  change: number;
  changePct: number;
  previousClose: number;
}

/**
 * Quotes for many symbols in ONE request.
 *
 * This is the whole rate-limit strategy. Fetching per-symbol turns a 30-stock
 * watchlist into 30 calls per refresh and burns a daily quota in an afternoon;
 * batched, the same refresh costs 1.
 *
 * Note the response shape changes with the number of symbols: a single symbol
 * returns a bare object, several return a keyed map. Handling only one shape
 * is the most common bug against this API.
 */
export async function getQuotes(symbols: string[]): Promise<Quote[]> {
  if (symbols.length === 0) return [];

  const url = new URL(`${BASE}/quote`);
  url.searchParams.set('symbol', symbols.join(','));
  url.searchParams.set('apikey', apiKey());

  const res = await fetch(url, { next: { revalidate: 45 } });
  if (!res.ok) throw new Error(`Quote request failed (${res.status}).`);

  const body = await res.json();
  const rows = symbols.length === 1 ? { [symbols[0]]: body } : body;

  return symbols
    .map((symbol) => {
      const row = rows[symbol];
      if (!row || row.status === 'error' || row.close === undefined) return null;
      const price = Number(row.close);
      const previousClose = Number(row.previous_close);
      return {
        symbol,
        price,
        change: price - previousClose,
        changePct: previousClose ? (price - previousClose) / previousClose : 0,
        previousClose,
      };
    })
    .filter((q): q is Quote => q !== null);
}

export interface Candle {
  date: string;
  close: number;
}

/**
 * Daily closes for one symbol, ascending.
 *
 * `outputsize` is capped by the provider; for multi-year backfills you page
 * backwards with end_date. Cache what comes back in daily_closes — a finished
 * trading day's close is immutable, so it never needs re-fetching.
 */
export async function getDailyCloses(
  symbol: string,
  start: string,
  end: string,
): Promise<Candle[]> {
  const url = new URL(`${BASE}/time_series`);
  url.searchParams.set('symbol', symbol);
  url.searchParams.set('interval', '1day');
  url.searchParams.set('start_date', start);
  url.searchParams.set('end_date', end);
  url.searchParams.set('outputsize', '5000');
  url.searchParams.set('order', 'ASC');
  url.searchParams.set('apikey', apiKey());

  const res = await fetch(url, { next: { revalidate: 3600 } });
  if (!res.ok) throw new Error(`History request failed for ${symbol}.`);

  const body = await res.json();
  if (body.status === 'error') {
    throw new Error(body.message ?? `No history available for ${symbol}.`);
  }

  return (body.values ?? []).map((v: { datetime: string; close: string }) => ({
    date: v.datetime.slice(0, 10),
    close: Number(v.close),
  }));
}

/** Symbol search for the "add a trade" field. */
export async function searchSymbols(query: string) {
  const url = new URL(`${BASE}/symbol_search`);
  url.searchParams.set('symbol', query);
  url.searchParams.set('outputsize', '8');

  const res = await fetch(url, { next: { revalidate: 86400 } });
  if (!res.ok) return [];

  const body = await res.json();
  return (body.data ?? [])
    .filter((d: { country: string }) => d.country === 'United States')
    .map((d: { symbol: string; instrument_name: string; exchange: string }) => ({
      symbol: d.symbol,
      name: d.instrument_name,
      exchange: d.exchange,
    }));
}
