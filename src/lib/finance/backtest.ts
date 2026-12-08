import { Point, addMonths, idxOnOrBefore, onOrAfter } from './series';
import { Flow, xirr } from './xirr';

/** Stamp duty of 0.005% applies to mutual fund purchases from 1 July 2020. */
export const STAMP_DUTY = 0.00005;
export const STAMP_FROM = 18444; // 2020-07-01
const netOfStamp = (amount: number, d: number) => (d >= STAMP_FROM ? amount * (1 - STAMP_DUTY) : amount);

export type SipRow = { d: number; invested: number; value: number };
export function sipBacktest(s: Point[], opts: { amount: number; start: number; end: number; stepUp: number }) {
  const { amount, start, end, stepUp } = opts;
  const buys: { d: number; nav: number; amount: number }[] = [];
  for (let i = 0; ; i++) {
    const due = addMonths(start, i);
    if (due > end) break;
    // Units are allotted at the first NAV on or after the instalment date.
    const p = onOrAfter(s, due);
    if (!p || p.d > end) break;
    if (p.d - due > 10) continue;
    buys.push({ d: p.d, nav: p.v, amount: amount * Math.pow(1 + stepUp, Math.floor(i / 12)) });
  }
  if (!buys.length) return null;
  let units = 0, invested = 0, next = 0;
  const rows: SipRow[] = [];
  for (const p of s) {
    if (p.d < buys[0].d || p.d > end) continue;
    while (next < buys.length && buys[next].d <= p.d) {
      const b = buys[next++];
      units += netOfStamp(b.amount, b.d) / b.nav;
      invested += b.amount;
    }
    rows.push({ d: p.d, invested, value: units * p.v });
  }
  const last = rows[rows.length - 1];
  const flows: Flow[] = buys.map((b) => ({ d: b.d, amount: -b.amount }));
  flows.push({ d: last.d, amount: last.value });
  let worst = { gap: 0, d: rows[0].d };
  for (const r of rows) {
    const gap = r.value / r.invested - 1;
    if (gap < worst.gap) worst = { gap, d: r.d };
  }
  return {
    rows, units, invested: last.invested, value: last.value,
    gain: last.value - last.invested, xirr: xirr(flows), instalments: buys.length, worst,
  };
}

export type SwpRow = { d: number; value: number; withdrawn: number };
export function swpBacktest(
  funds: { series: Point[]; weight: number }[],
  opts: { corpus: number; monthly: number; start: number; end: number; stepUp: number; rebalance: boolean },
) {
  const { corpus, monthly, stepUp, rebalance } = opts;
  const totalW = funds.reduce((a, f) => a + f.weight, 0);
  if (!funds.length || totalW <= 0) return null;
  const weights = funds.map((f) => f.weight / totalW);
  const start = Math.max(opts.start, ...funds.map((f) => f.series[0]?.d ?? Infinity));
  const end = Math.min(opts.end, ...funds.map((f) => f.series[f.series.length - 1]?.d ?? -Infinity));
  if (!(start < end)) return null;
  const dates = [...new Set(funds.flatMap((f) => f.series.map((p) => p.d)))]
    .filter((d) => d >= start && d <= end).sort((a, b) => a - b);
  if (!dates.length) return null;
  const nav = (i: number, d: number) => funds[i].series[Math.max(0, idxOnOrBefore(funds[i].series, d))].v;

  const first = dates[0];
  let units = funds.map((_, i) => netOfStamp(corpus * weights[i], first) / nav(i, first));
  let month = 1, withdrawn = 0, depletedOn: number | null = null, count = 0;
  const rows: SwpRow[] = [];
  const flows: Flow[] = [{ d: first, amount: -corpus }];
  for (const d of dates) {
    let values = units.map((u, i) => u * nav(i, d));
    let total = values.reduce((a, b) => a + b, 0);
    while (depletedOn === null && addMonths(first, month) <= d) {
      const due = monthly * Math.pow(1 + stepUp, Math.floor((month - 1) / 12));
      const paid = Math.min(due, total);
      const keep = total > 0 ? (total - paid) / total : 0;
      units = units.map((u) => u * keep); // redeem every fund in proportion to its value
      total -= paid; withdrawn += paid; count++;
      flows.push({ d, amount: paid });
      if (total <= 0.005) depletedOn = d;
      else if (rebalance && month % 12 === 0) units = funds.map((_, i) => (total * weights[i]) / nav(i, d));
      month++;
    }
    values = units.map((u, i) => u * nav(i, d));
    total = values.reduce((a, b) => a + b, 0);
    rows.push({ d, value: total, withdrawn });
    if (depletedOn !== null) break;
  }
  const last = rows[rows.length - 1];
  flows.push({ d: last.d, amount: last.value });
  return {
    rows, start: first, end: last.d, finalValue: last.value, withdrawn, count, depletedOn,
    lowest: Math.min(...rows.map((r) => r.value)), xirr: xirr(flows),
  };
}
