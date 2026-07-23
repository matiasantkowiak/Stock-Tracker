import { NextResponse } from 'next/server';
import { db, schema } from '@/db';
import { desc, eq } from 'drizzle-orm';

export const dynamic = 'force-dynamic';

export async function GET() {
  const rows = await db
    .select()
    .from(schema.transactions)
    .orderBy(desc(schema.transactions.tradeDate));
  return NextResponse.json(rows);
}

export async function POST(request: Request) {
  const body = await request.json();
  const symbol = String(body.symbol ?? '').trim().toUpperCase();
  const shares = Number(body.shares);
  const price = Number(body.price);

  // Validate here, not in the component. The route is the boundary anyone
  // can reach with curl; the form is only the friendly path to it.
  if (!symbol) {
    return NextResponse.json({ error: 'Pick a symbol.' }, { status: 400 });
  }
  if (!Number.isFinite(shares) || shares <= 0) {
    return NextResponse.json({ error: 'Shares must be more than 0.' }, { status: 400 });
  }
  if (!Number.isFinite(price) || price <= 0) {
    return NextResponse.json({ error: 'Price must be more than 0.' }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(body.tradeDate ?? '')) {
    return NextResponse.json({ error: 'Use a YYYY-MM-DD trade date.' }, { status: 400 });
  }
  if (body.tradeDate > new Date().toISOString().slice(0, 10)) {
    return NextResponse.json({ error: 'That date is in the future.' }, { status: 400 });
  }

  const [row] = await db
    .insert(schema.transactions)
    .values({
      symbol,
      tradeDate: body.tradeDate,
      side: body.side === 'sell' ? 'sell' : 'buy',
      shares: String(shares),
      price: String(price),
      fees: String(Number(body.fees) || 0),
      note: body.note ?? null,
    })
    .returning();

  return NextResponse.json(row, { status: 201 });
}

export async function DELETE(request: Request) {
  const id = Number(new URL(request.url).searchParams.get('id'));
  if (!id) return NextResponse.json({ error: 'Missing id.' }, { status: 400 });
  await db.delete(schema.transactions).where(eq(schema.transactions.id, id));
  return NextResponse.json({ ok: true });
}
