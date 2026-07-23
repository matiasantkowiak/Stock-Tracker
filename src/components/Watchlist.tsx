'use client';

import { useState } from 'react';
import { money, percent, toneClass } from '@/lib/format';
import type { Quote } from '@/lib/market';

/** Symbols you're following but don't own. Deliberately separate from
 *  holdings — mixing them makes it unclear what you're actually exposed to. */
export function Watchlist({
  quotes,
  onChange,
}: {
  quotes: Quote[];
  onChange: () => void;
}) {
  const [symbol, setSymbol] = useState('');
  const [busy, setBusy] = useState(false);

  async function add() {
    if (!symbol.trim()) return;
    setBusy(true);
    await fetch('/api/quotes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol }),
    });
    setSymbol('');
    setBusy(false);
    onChange();
  }

  async function remove(ticker: string) {
    await fetch(`/api/quotes?symbol=${ticker}`, { method: 'DELETE' });
    onChange();
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2 className="eyebrow">Watchlist</h2>
      </div>

      <div className="card-body" style={{ display: 'flex', gap: 8 }}>
        <input
          className="num"
          aria-label="Symbol to watch"
          placeholder="TICKER"
          value={symbol}
          onChange={(e) => setSymbol(e.target.value.toUpperCase())}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          style={{
            flex: 1,
            border: '1px solid var(--rule-strong)',
            borderRadius: 7,
            padding: '8px 10px',
            fontSize: 13,
          }}
        />
        <button className="btn" onClick={add} disabled={busy}>
          Watch
        </button>
      </div>

      {quotes.length === 0 ? (
        <div className="empty" style={{ paddingTop: 0 }}>
          Add a ticker to follow prices without owning it.
        </div>
      ) : (
        <table className="table">
          <tbody>
            {quotes.map((q) => (
              <tr key={q.symbol}>
                <td>
                  <span className="ticker">{q.symbol}</span>
                </td>
                <td className="num">{money(q.price)}</td>
                <td className={`num ${toneClass(q.change)}`}>
                  {percent(q.changePct, true)}
                </td>
                <td style={{ width: 40 }}>
                  <button
                    className="btn btn-quiet"
                    onClick={() => remove(q.symbol)}
                    aria-label={`Stop watching ${q.symbol}`}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
