'use client';

import { useState } from 'react';

const today = () => new Date().toISOString().slice(0, 10);

/** Records what you did, not what you hold. The trade date is free to be any
 *  past day — backdating is the normal case when you're entering history. */
export function AddTransaction({ onAdded }: { onAdded: () => void }) {
  const [form, setForm] = useState({
    symbol: '',
    side: 'buy',
    shares: '',
    price: '',
    tradeDate: today(),
    fees: '',
  });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [key]: e.target.value });

  async function save() {
    setBusy(true);
    setError(null);

    const res = await fetch('/api/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    });

    setBusy(false);

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? 'That trade could not be saved.');
      return;
    }

    setForm({ ...form, symbol: '', shares: '', price: '', fees: '' });
    onAdded();
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2 className="eyebrow">Record a trade</h2>
      </div>

      <div className="card-body">
        <div className="form-grid">
          <div className="field">
            <label htmlFor="tx-symbol">Symbol</label>
            <input
              id="tx-symbol"
              value={form.symbol}
              placeholder="AAPL"
              onChange={(e) =>
                setForm({ ...form, symbol: e.target.value.toUpperCase() })
              }
            />
          </div>

          <div className="field">
            <label htmlFor="tx-side">Side</label>
            <select id="tx-side" value={form.side} onChange={set('side')}>
              <option value="buy">Buy</option>
              <option value="sell">Sell</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="tx-shares">Shares</label>
            <input
              id="tx-shares"
              type="number"
              step="any"
              min="0"
              value={form.shares}
              onChange={set('shares')}
            />
          </div>

          <div className="field">
            <label htmlFor="tx-price">Price</label>
            <input
              id="tx-price"
              type="number"
              step="any"
              min="0"
              value={form.price}
              onChange={set('price')}
            />
          </div>

          <div className="field">
            <label htmlFor="tx-date">Trade date</label>
            <input
              id="tx-date"
              type="date"
              max={today()}
              value={form.tradeDate}
              onChange={set('tradeDate')}
            />
          </div>

          <div className="field">
            <label htmlFor="tx-fees">Fees</label>
            <input
              id="tx-fees"
              type="number"
              step="any"
              min="0"
              placeholder="0"
              value={form.fees}
              onChange={set('fees')}
            />
          </div>

          <button className="btn" onClick={save} disabled={busy}>
            {busy ? 'Saving…' : 'Save trade'}
          </button>
        </div>

        {error && (
          <p className="notice" role="alert">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
