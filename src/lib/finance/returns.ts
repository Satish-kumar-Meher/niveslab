import { Point, addMonths, idxOnOrBefore, onOrBefore, parts } from './series';

export const absoluteReturn = (start: number, end: number) => end / start - 1;
/** Compound annual growth rate on an Actual/365 basis. */
export const cagr = (start: number, end: number, days: number) =>
  days > 0 && start > 0 && end >= 0 ? Math.pow(end / start, 365 / days) - 1 : NaN;

/** A start NAV older than this many days before the target date means the data has a gap. */
const MAX_GAP = 10;

export type PeriodReturn = { label: string; months: number; value: number | null; annualised: boolean };
export const PERIODS: [string, number][] = [
  ['1M', 1], ['3M', 3], ['6M', 6], ['1Y', 12], ['3Y', 36], ['5Y', 60], ['7Y', 84], ['10Y', 120],
];

/** Point-to-point returns ending on the latest NAV. Over 1 year is annualised. */
export function trailingReturns(s: Point[]): PeriodReturn[] {
  const end = s[s.length - 1];
  return PERIODS.map(([label, months]) => {
    const target = end ? addMonths(end.d, -months) : 0;
    const start = end ? onOrBefore(s, target) : undefined;
    const annualised = months > 12;
    if (!end || !start || target - start.d > MAX_GAP) return { label, months, value: null, annualised };
    const value = annualised ? cagr(start.v, end.v, end.d - start.d) : absoluteReturn(start.v, end.v);
    return { label, months, value, annualised };
  });
}

export type Rolling = { d: number; v: number };
/** CAGR (or absolute return for <= 1 year) of every window of `months` ending on each NAV date. */
export function rollingReturns(s: Point[], months: number): Rolling[] {
  const out: Rolling[] = [];
  for (const end of s) {
    const target = addMonths(end.d, -months);
    const i = idxOnOrBefore(s, target);
    if (i < 0 || target - s[i].d > MAX_GAP) continue;
    const v = months > 12 ? cagr(s[i].v, end.v, end.d - s[i].d) : absoluteReturn(s[i].v, end.v);
    out.push({ d: end.d, v });
  }
  return out;
}

export function quantile(sorted: number[], q: number): number {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function summarise(values: number[], target: number) {
  const x = [...values].sort((a, b) => a - b);
  const n = x.length;
  return {
    count: n,
    min: x[0] ?? NaN,
    max: x[n - 1] ?? NaN,
    median: quantile(x, 0.5),
    mean: n ? x.reduce((a, b) => a + b, 0) / n : NaN,
    negativeShare: n ? x.filter((v) => v < 0).length / n : NaN,
    targetShare: n ? x.filter((v) => v >= target).length / n : NaN,
  };
}

/** Month-end to month-end returns. The first (partial) month is skipped. */
export function monthlyReturns(s: Point[]): { y: number; m: number; v: number }[] {
  const ends: Point[] = [];
  for (let i = 0; i < s.length; i++) {
    const a = parts(s[i].d);
    const b = s[i + 1] ? parts(s[i + 1].d) : null;
    if (!b || a.m !== b.m || a.y !== b.y) ends.push(s[i]);
  }
  return ends.slice(1).map((p, i) => {
    const { y, m } = parts(p.d);
    return { y, m, v: p.v / ends[i].v - 1 };
  });
}

/** Calendar-year returns, measured from the previous year's last NAV. */
export function calendarReturns(s: Point[]): { year: number; v: number; partial: boolean }[] {
  if (!s.length) return [];
  const last = new Map<number, Point>();
  for (const p of s) last.set(parts(p.d).y, p);
  const years = [...last.keys()].sort((a, b) => a - b);
  const latest = parts(s[s.length - 1].d);
  return years.map((year, i) => {
    const base = i === 0 ? s[0] : last.get(years[i - 1])!;
    const partial = i === 0 || (year === latest.y && !(latest.m === 12 && latest.d >= 29));
    return { year, v: last.get(year)!.v / base.v - 1, partial };
  });
}
