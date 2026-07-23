import { NextResponse } from 'next/server';
import { db, schema } from '@/db';
import { getQuotes, searchSymbols } from '@/lib/market';
import { eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;

  const query = params.get('search');
  if (query) return NextResponse.json(await searchSymbols(query));

  const rows = await db.select().from(schema.watchlist);
  const symbols = rows.map((r) => r.symbol);
  return NextResponse.json(await getQuotes(symbols));
}

export async function POST(request: Request) {
  const { symbol } = await request.json();
  const clean = String(symbol ?? '').trim().toUpperCase();
  if (!clean) return NextResponse.json({ error: 'Pick a symbol.' }, { status: 400 });

  await db.insert(schema.watchlist).values({ symbol: clean }).onConflictDoNothing();
  return NextResponse.json({ ok: true }, { status: 201 });
}

export async function DELETE(request: Request) {
  const symbol = new URL(request.url).searchParams.get('symbol');
  if (!symbol) return NextResponse.json({ error: 'Missing symbol.' }, { status: 400 });
  await db.delete(schema.watchlist).where(eq(schema.watchlist.symbol, symbol));
  return NextResponse.json({ ok: true });
}
