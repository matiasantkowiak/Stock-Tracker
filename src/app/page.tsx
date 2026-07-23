'use client';

import { useCallback, useEffect, useState } from 'react';
import { PortfolioChart } from '@/components/PortfolioChart';
import { HoldingsTable } from '@/components/HoldingsTable';
import { AddTransaction } from '@/components/AddTransaction';
import { Watchlist } from '@/components/Watchlist';
import { money, percent, toneClass } from '@/lib/format';
import type { DayPoint, Position } from '@/lib/portfolio';
import type { Quote } from '@/lib/market';

const RANGES = ['1M', '3M', '6M', '1Y', 'ALL'] as const;

interface Totals {
  value: number;
  cost: number;
  unrealized: number;
  realized: number;
  returnPct: number | null;
  dayChange: number;
  dayChangePct: number;
}

export default function Dashboard() {
  const [range, setRange] = useState<string>('1Y');
  const [timeline, setTimeline] = useState<DayPoint[]>([]);
  const [positions, setPositions] = useState<Position[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [watched, setWatched] = useState<Quote[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [portfolio, quotes] = await Promise.all([
        fetch(`/api/portfolio?range=${range}`).then((r) => r.json()),
        fetch('/api/quotes').then((r) => r.json()),
      ]);

      if (portfolio.error) throw new Error(portfolio.error);

      setTimeline(portfolio.timeline ?? []);
      setPositions(portfolio.positions ?? []);
      setTotals(portfolio.totals ?? null);
      setWatched(Array.isArray(quotes) ? quotes : []);
    } catch {
      setError('Could not reach the market data service. Check your API key.');
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load();
  }, [load]);

  // Refresh quotes while the tab is open, but only while it's visible —
  // a background tab polling all day is how you burn a daily quota.
  useEffect(() => {
    const tick = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, 60_000);
    return () => clearInterval(tick);
  }, [load]);

  const profit = totals?.unrealized ?? 0;

  return (
    <main className="shell">
      <header className="masthead">
        <h1 className="wordmark">
          Ledger <span>/ portfolio</span>
        </h1>
        <div className="range" role="group" aria-label="Chart range">
          {RANGES.map((r) => (
            <button
              key={r}
              aria-pressed={range === r}
              onClick={() => setRange(r)}
            >
              {r}
            </button>
          ))}
        </div>
      </header>

      <section className="card">
        <div className="card-body" style={{ paddingBottom: 12 }}>
          <p className="eyebrow">Total value</p>
          <p className="headline-value">
            {loading && !totals ? '—' : money(totals?.value ?? 0)}
          </p>

          <div className="headline-row">
            <div className="stat">
              <span className="stat-label">Today</span>
              <span className={`stat-value ${toneClass(totals?.dayChange ?? 0)}`}>
                {money(totals?.dayChange ?? 0, { signed: true })} ·{' '}
                {percent(totals?.dayChangePct ?? 0, true)}
              </span>
            </div>
            <div className="stat">
              <span className="stat-label">Unrealized</span>
              <span className={`stat-value ${toneClass(profit)}`}>
                {money(profit, { signed: true })} ·{' '}
                {percent(totals?.returnPct ?? null, true)}
              </span>
            </div>
            <div className="stat">
              <span className="stat-label">Realized</span>
              <span className={`stat-value ${toneClass(totals?.realized ?? 0)}`}>
                {money(totals?.realized ?? 0, { signed: true })}
              </span>
            </div>
            <div className="stat">
              <span className="stat-label">Invested</span>
              <span className="stat-value">{money(totals?.cost ?? 0)}</span>
            </div>
          </div>

          {error && (
            <p className="notice" role="alert">
              {error}
            </p>
          )}
        </div>

        <PortfolioChart data={timeline} />

        <div className="legend">
          <span className="legend-key">
            <span className="swatch" /> Market value
          </span>
          <span className="legend-key">
            <span className="swatch swatch-dashed" /> Money you put in
          </span>
          <span className="legend-key">
            <span className="swatch swatch-band" /> The gap is your profit
          </span>
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2 className="eyebrow">Holdings</h2>
          <span className="num" style={{ fontSize: 12, color: 'var(--muted)' }}>
            {positions.filter((p) => p.shares > 0).length} open
          </span>
        </div>
        <HoldingsTable positions={positions} />
      </section>

      <div className="columns">
        <AddTransaction onAdded={load} />
        <Watchlist quotes={watched} onChange={load} />
      </div>
    </main>
  );
}
