import { dayToIso, DAY_MS } from './finance/series';

const ok = (x: number | null | undefined): x is number => typeof x === 'number' && Number.isFinite(x);
export const pct = (x: number | null | undefined, digits = 2) => (ok(x) ? `${(x * 100).toFixed(digits)}%` : '–');
export const signedPct = (x: number | null | undefined, digits = 2) => (ok(x) ? `${x > 0 ? '+' : ''}${pct(x, digits)}` : '–');
export const fixed = (x: number | null | undefined, digits = 2) => (ok(x) ? x.toFixed(digits) : '–');
export const inr = (x: number | null | undefined) =>
  ok(x) ? new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(x) : '–';
/** Compact Indian units: lakh and crore. */
export function inrShort(x: number): string {
  if (!ok(x)) return '–';
  const a = Math.abs(x), s = x < 0 ? '-' : '';
  if (a >= 1e7) return `${s}₹${(a / 1e7).toFixed(2)} Cr`;
  if (a >= 1e5) return `${s}₹${(a / 1e5).toFixed(2)} L`;
  if (a >= 1e3) return `${s}₹${(a / 1e3).toFixed(1)}K`;
  return `${s}₹${a.toFixed(0)}`;
}
export const date = (d: number) =>
  new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(d * DAY_MS);
export const monthYear = (d: number) =>
  new Intl.DateTimeFormat('en-IN', { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(d * DAY_MS);
export const today = () => Math.floor(Date.now() / DAY_MS);
export { dayToIso };
export const tone = (x: number | null | undefined) => (!ok(x) || x === 0 ? '' : x > 0 ? 'text-up' : 'text-down');

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const esc = (c: string | number) => {
    let s = String(c);
    if (typeof c === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`; // block spreadsheet formula injection
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const url = URL.createObjectURL(new Blob([rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}
