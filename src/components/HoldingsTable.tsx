'use client';

import { money, percent, shares as fmtShares, toneClass } from '@/lib/format';
import type { Position } from '@/lib/portfolio';

/** Current positions, sorted by size. Realized P&L gets its own column so a
 *  closed winner doesn't silently vanish from your record. */
export function HoldingsTable({ positions }: { positions: Position[] }) {
  if (positions.length === 0) {
    return (
      <div className="empty">
        <strong>No holdings yet</strong>
        Your first trade will show up here with its cost basis and profit.
      </div>
    );
  }

  return (
    <table className="table">
      <thead>
        <tr>
          <th scope="col">Holding</th>
          <th scope="col">Last</th>
          <th scope="col">Cost</th>
          <th scope="col">Value</th>
          <th scope="col">Profit</th>
        </tr>
      </thead>
      <tbody>
        {positions.map((p) => (
          <tr key={p.symbol}>
            <td>
              <span className="ticker">{p.symbol}</span>
              <span className="sub">
                {p.shares > 0
                  ? `${fmtShares(p.shares)} sh @ ${money(p.avgCost)}`
                  : 'Closed'}
              </span>
            </td>
            <td className="num">{p.lastPrice > 0 ? money(p.lastPrice) : '—'}</td>
            <td className="num">{money(p.costBasis)}</td>
            <td className="num">{money(p.marketValue)}</td>
            <td className={`num ${toneClass(p.profit)}`}>
              {money(p.profit, { signed: true })}
              <span className="sub">{percent(p.returnPct, true)}</span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
