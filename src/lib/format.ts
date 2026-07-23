/** Display formatting. Kept apart from calculation so rounding for the eye
 *  never leaks into rounding for the math. */

export function money(
  n: number,
  opts: { signed?: boolean; compact?: boolean } = {},
): string {
  const { signed = false, compact = false } = opts;
  const sign = signed && n > 0 ? '+' : n < 0 ? '-' : '';
  const abs = Math.abs(n);

  if (compact && abs >= 1000) {
    const scaled = abs >= 1_000_000 ? abs / 1_000_000 : abs / 1000;
    const suffix = abs >= 1_000_000 ? 'M' : 'K';
    return `${sign}$${scaled.toFixed(scaled >= 100 ? 0 : 1)}${suffix}`;
  }

  return `${sign}$${abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function percent(n: number | null, signed = false): string {
  if (n === null || !Number.isFinite(n)) return '—';
  const sign = signed && n > 0 ? '+' : '';
  return `${sign}${(n * 100).toFixed(2)}%`;
}

export function shares(n: number): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: 4 });
}

/** Dates are stored as plain YYYY-MM-DD. Parsing them with new Date() applies
 *  the local timezone and can shift the day backwards — so format by hand. */
export function shortDate(iso: string, long = false): string {
  const [y, m, d] = iso.split('-');
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const label = `${months[Number(m) - 1]} ${Number(d)}`;
  return long ? `${label}, ${y}` : label;
}

export function toneClass(n: number): string {
  return n > 0 ? 'gain' : n < 0 ? 'loss' : '';
}
