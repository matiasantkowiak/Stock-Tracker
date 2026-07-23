'use client';

import {
  Area,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { money, percent, shortDate } from '@/lib/format';
import type { DayPoint } from '@/lib/portfolio';

/**
 * The signature element.
 *
 * Most portfolio charts draw one line and leave you to guess whether it's
 * above what you paid. This one draws your net cash in as a dashed baseline
 * and shades the gap to market value — jade when you're ahead, clay when
 * you're behind. Profit becomes the literal area between the two lines,
 * which is what profit actually is.
 *
 * Recharts can't fill between two series directly, so each band is a stacked
 * pair: an invisible floor at the lower of the two lines, then a coloured
 * band of the difference on top. Only one of the two bands is ever non-zero
 * on a given day, so they can't overlap.
 */
export function PortfolioChart({ data }: { data: DayPoint[] }) {
  if (data.length === 0) {
    return (
      <div className="empty">
        <strong>Nothing to chart yet</strong>
        Add a trade below and the value line starts on its trade date.
      </div>
    );
  }

  const banded = data.map((d) => ({
    ...d,
    floor: Math.min(d.value, d.basis),
    gainBand: Math.max(0, d.value - d.basis),
    lossBand: Math.max(0, d.basis - d.value),
  }));

  const values = banded.flatMap((d) => [d.value, d.basis]);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const pad = (high - low || high || 1) * 0.12;

  return (
    <ResponsiveContainer width="100%" height={310}>
      <ComposedChart
        data={banded}
        margin={{ top: 8, right: 8, bottom: 4, left: 8 }}
      >
        <XAxis
          dataKey="date"
          tickFormatter={shortDate}
          tick={{ fontSize: 11, fill: '#77828f', fontFamily: 'IBM Plex Mono' }}
          axisLine={{ stroke: '#dce1e7' }}
          tickLine={false}
          minTickGap={44}
        />
        <YAxis
          domain={[low - pad, high + pad]}
          tickFormatter={(v: number) => money(v, { compact: true })}
          tick={{ fontSize: 11, fill: '#77828f', fontFamily: 'IBM Plex Mono' }}
          axisLine={false}
          tickLine={false}
          width={58}
        />

        {/* Invisible floors — they only lift the coloured bands into place. */}
        <Area
          dataKey="floor"
          stackId="gain"
          stroke="none"
          fill="none"
          isAnimationActive={false}
        />
        <Area
          dataKey="gainBand"
          stackId="gain"
          stroke="none"
          fill="var(--gain-wash)"
          isAnimationActive={false}
        />
        <Area
          dataKey="floor"
          stackId="loss"
          stroke="none"
          fill="none"
          isAnimationActive={false}
        />
        <Area
          dataKey="lossBand"
          stackId="loss"
          stroke="none"
          fill="var(--loss-wash)"
          isAnimationActive={false}
        />

        {/* Break-even: the money you've actually put in. */}
        <Line
          dataKey="basis"
          stroke="var(--basis)"
          strokeWidth={1.5}
          strokeDasharray="4 3"
          dot={false}
          isAnimationActive={false}
        />
        <Line
          dataKey="value"
          stroke="var(--ink)"
          strokeWidth={2}
          dot={false}
          isAnimationActive={false}
        />

        <Tooltip content={<ChartTooltip />} cursor={{ stroke: '#c3ccd6' }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}

function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: DayPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const d = payload[0].payload;
  const up = d.profit >= 0;

  return (
    <div className="tooltip">
      <div className="tooltip-date">{shortDate(d.date, true)}</div>
      <div className="tooltip-row">
        <span>Value</span>
        <span>{money(d.value)}</span>
      </div>
      <div className="tooltip-row">
        <span>Invested</span>
        <span>{money(d.basis)}</span>
      </div>
      <div className="tooltip-row" style={{ color: up ? '#5fd3ad' : '#f0937c' }}>
        <span>{up ? 'Profit' : 'Loss'}</span>
        <span>
          {money(d.profit, { signed: true })}
          {d.returnPct !== null && ` · ${percent(d.returnPct, true)}`}
        </span>
      </div>
    </div>
  );
}
