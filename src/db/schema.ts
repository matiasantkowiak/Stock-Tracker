import {
  pgTable,
  serial,
  text,
  date,
  numeric,
  timestamp,
  index,
  unique,
} from 'drizzle-orm/pg-core';

/**
 * The append-only record of what you actually did.
 *
 * This is the only source of truth about your portfolio. Current holdings are
 * derived from it, never stored — storing positions instead would make every
 * historical chart impossible to compute after the fact.
 *
 * numeric() rather than real(): money in floating point drifts, and drift in a
 * cost basis is the kind of bug you find six months later.
 */
export const transactions = pgTable(
  'transactions',
  {
    id: serial('id').primaryKey(),
    symbol: text('symbol').notNull(),
    tradeDate: date('trade_date').notNull(),
    side: text('side', { enum: ['buy', 'sell'] }).notNull(),
    shares: numeric('shares', { precision: 18, scale: 6 }).notNull(),
    price: numeric('price', { precision: 18, scale: 4 }).notNull(),
    fees: numeric('fees', { precision: 18, scale: 4 }).notNull().default('0'),
    note: text('note'),
    createdAt: timestamp('created_at').notNull().defaultNow(),
  },
  (t) => [index('tx_symbol_date_idx').on(t.symbol, t.tradeDate)],
);

/**
 * Corporate actions. Without this table, any position you held through a split
 * reports a catastrophic fake loss the moment the price restates.
 *
 * ratio 4 means 4-for-1: one old share becomes four. Reverse splits use a
 * fraction (a 1-for-10 is ratio 0.1).
 */
export const splits = pgTable(
  'splits',
  {
    id: serial('id').primaryKey(),
    symbol: text('symbol').notNull(),
    exDate: date('ex_date').notNull(),
    ratio: numeric('ratio', { precision: 12, scale: 6 }).notNull(),
  },
  (t) => [unique('split_symbol_date_uq').on(t.symbol, t.exDate)],
);

/** Symbols you're watching but don't own. Purely a display list. */
export const watchlist = pgTable('watchlist', {
  id: serial('id').primaryKey(),
  symbol: text('symbol').notNull().unique(),
  addedAt: timestamp('added_at').notNull().defaultNow(),
});

/**
 * Cached daily closes.
 *
 * Backfilling history is the expensive call, and closes never change once the
 * day is done — so cache them permanently and only ever fetch the gap between
 * your newest cached row and today.
 */
export const dailyCloses = pgTable(
  'daily_closes',
  {
    symbol: text('symbol').notNull(),
    closeDate: date('close_date').notNull(),
    close: numeric('close', { precision: 18, scale: 4 }).notNull(),
  },
  (t) => [unique('close_symbol_date_uq').on(t.symbol, t.closeDate)],
);
