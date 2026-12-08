/** All dates are whole days since 1970-01-01 (UTC), so there is no timezone drift. */
export type Point = { d: number; v: number };

export const DAY_MS = 86_400_000;
export const toDay = (y: number, m: number, d: number) => Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
export const isoToDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return toDay(y, m, d);
};
export const dayToIso = (d: number) => new Date(d * DAY_MS).toISOString().slice(0, 10);
export const parts = (d: number) => {
  const x = new Date(d * DAY_MS);
  return { y: x.getUTCFullYear(), m: x.getUTCMonth() + 1, d: x.getUTCDate() };
};

/** Calendar month arithmetic; clamps to month end (31 Mar - 1 month = 28/29 Feb). */
export function addMonths(day: number, n: number): number {
  const p = parts(day);
  const total = p.y * 12 + (p.m - 1) + n;
  const y = Math.floor(total / 12);
  const m = total - y * 12 + 1;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return toDay(y, m, Math.min(p.d, last));
}

/** Index of the last point with date <= d, or -1. */
export function idxOnOrBefore(s: Point[], d: number): number {
  let lo = 0, hi = s.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (s[mid].d <= d) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}
export const onOrBefore = (s: Point[], d: number): Point | undefined => s[idxOnOrBefore(s, d)];
/** First point with date >= d. */
export function onOrAfter(s: Point[], d: number): Point | undefined {
  const i = idxOnOrBefore(s, d - 1);
  return s[i + 1];
}
export const slice = (s: Point[], from: number, to: number) => s.filter((p) => p.d >= from && p.d <= to);

/** Evenly thins a long series for charting, always keeping the last point. */
export function downsample<T>(rows: T[], max = 400): T[] {
  if (rows.length <= max) return rows;
  const step = (rows.length - 1) / (max - 1);
  return Array.from({ length: max }, (_, i) => rows[Math.round(i * step)]);
}
