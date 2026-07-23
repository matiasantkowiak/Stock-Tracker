# Ledger

A personal portfolio tracker. Answers one question well: *how much of my own
money is in this, and what is it worth now?*

- Watchlist with live quotes
- Portfolio value charted over any range, back to your first trade
- Realized and unrealized profit, per position and in total
- Backdated trades — enter history from years ago and the chart fills in

## Setup

```bash
npm install
cp .env.example .env.local   # fill in both values
npm run db:push              # creates the tables
npm run dev
```

Two accounts, both free, neither needs a card:

1. **Postgres** — [neon.tech](https://neon.tech) or Supabase. Paste the
   connection string into `DATABASE_URL`.
2. **Market data** — [twelvedata.com](https://twelvedata.com/pricing). Paste the
   key into `TWELVE_DATA_API_KEY`.

Deploy by pushing to GitHub and importing on Vercel. Add both env vars in the
Vercel project settings — `.env.local` is gitignored and won't travel with the
repo.

## How it works

**Transactions are the only source of truth.** The `transactions` table records
what you did; holdings are computed from it, never stored. This is the whole
reason historical charts are possible: if you stored `{AAPL: 10 shares}` you
could only ever know today's value. Replaying trades against historical closes
lets you value any past day, including days before this app existed.

**`src/lib/portfolio.ts` holds all the math** as pure functions — no network,
no database, no clock. That's what makes it testable, and it's covered by
`tests/portfolio.test.ts`:

```bash
npm test
```

Four things in there are easy to get wrong and are all pinned by a test:

| Trap | What goes wrong without it |
|---|---|
| Weekends and holidays | No close price, so the chart gaps or reads as $0 |
| Stock splits | A pre-split buy reports a huge fake loss |
| Partial sells | Cost basis and realized profit drift apart |
| Float accumulation | Hundreds of fractional buys stop summing cleanly |

**Rate limits** are handled by batching. Quotes for the whole watchlist go out
as one request, not one per symbol, and responses are cached server-side for
45 seconds. Polling pauses when the tab isn't visible.

**The API key never reaches the browser.** All provider calls run inside route
handlers under `src/app/api/`. Calling the provider from a component would
leak the key and fail CORS anyway.

## Design

Gains read as deep jade, losses as clay — information, not alarm. Every figure
is set in mono with tabular figures so columns align and a ticking price
doesn't reflow its row.

The chart is the one place the design spends any boldness: your net cash in is
drawn as a dashed baseline, market value as a solid line, and the gap between
them is shaded. Profit is the literal area between what you put in and what
it's worth.

## Worth adding next

- Cache `daily_closes` after the first fetch. Finished closes never change, so
  you only ever need to fetch the gap since your newest cached row — this is
  the single biggest saving on your API quota.
- Auto-fill splits rather than entering them by hand.
- Dividends, as a transaction type that adds to value without adding to basis.
- Time-weighted return, if you want to compare yourself to an index without
  deposits distorting the number.
