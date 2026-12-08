import { Point, onOrBefore } from './series';
import { cagr, monthlyReturns } from './returns';

export const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
/** Sample standard deviation (n - 1). */
export function stdev(x: number[]): number {
  if (x.length < 2) return NaN;
  const m = mean(x);
  return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1));
}
export const dailyReturns = (s: Point[]) => s.slice(1).map((p, i) => p.v / s[i].v - 1);
/** Observed NAVs per year: about 250 for equity funds, 365 for liquid funds. */
export const periodsPerYear = (s: Point[]) =>
  s.length > 1 ? ((s.length - 1) * 365) / (s[s.length - 1].d - s[0].d) : 252;

export function drawdownSeries(s: Point[]): Point[] {
  let peak = -Infinity;
  return s.map((p) => { peak = Math.max(peak, p.v); return { d: p.d, v: p.v / peak - 1 }; });
}

export type Drawdown = {
  depth: number; peak: Point; trough: Point; recovery: Point | null;
};
/** Every peak-to-recovery episode that fell at least `threshold` (0.1 = 10%). */
export function drawdownEpisodes(s: Point[], threshold: number): Drawdown[] {
  const out: Drawdown[] = [];
  if (!s.length) return out;
  let peak = s[0], trough = s[0];
  const push = (recovery: Point | null) => {
    const depth = trough.v / peak.v - 1;
    if (depth <= -threshold + 1e-9 && depth < 0) out.push({ depth, peak, trough, recovery });
  };
  for (const p of s) {
    if (p.v >= peak.v) { push(p); peak = p; trough = p; }
    else if (p.v < trough.v) trough = p;
  }
  push(null);
  return out;
}
export function maxDrawdown(s: Point[]): Drawdown | null {
  const all = drawdownEpisodes(s, 0);
  return all.length ? all.reduce((a, b) => (b.depth < a.depth ? b : a)) : null;
}

export type RiskStats = {
  cagr: number; volatility: number; downsideDeviation: number; sharpe: number; sortino: number;
  maxDrawdown: number; calmar: number; positiveMonths: number; bestMonth: number; worstMonth: number;
};
/** `rf` is the annual risk-free rate as a fraction. */
export function riskStats(s: Point[], rf: number): RiskStats | null {
  if (s.length < 30) return null;
  const r = dailyReturns(s);
  const ppy = periodsPerYear(s);
  const growth = cagr(s[0].v, s[s.length - 1].v, s[s.length - 1].d - s[0].d);
  const volatility = stdev(r) * Math.sqrt(ppy);
  const hurdle = Math.pow(1 + rf, 1 / ppy) - 1;
  const downsideDeviation = Math.sqrt(mean(r.map((x) => Math.min(0, x - hurdle) ** 2))) * Math.sqrt(ppy);
  const mdd = maxDrawdown(s)?.depth ?? 0;
  const months = monthlyReturns(s).map((x) => x.v);
  return {
    cagr: growth, volatility, downsideDeviation,
    sharpe: (growth - rf) / volatility,
    sortino: (growth - rf) / downsideDeviation,
    maxDrawdown: mdd,
    calmar: mdd < 0 ? growth / Math.abs(mdd) : NaN,
    positiveMonths: months.length ? months.filter((x) => x > 0).length / months.length : NaN,
    bestMonth: months.length ? Math.max(...months) : NaN,
    worstMonth: months.length ? Math.min(...months) : NaN,
  };
}

/** Restricts several series to the dates all of them have. */
export function alignSeries(list: Point[][]): Point[][] {
  if (!list.length) return [];
  const sets = list.map((s) => new Set(s.map((p) => p.d)));
  return list.map((s) => s.filter((p) => sets.every((set) => set.has(p.d))));
}

export function correlation(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length < 2) return NaN;
  const ma = mean(a), mb = mean(b);
  let cov = 0, va = 0, vb = 0;
  for (let i = 0; i < a.length; i++) {
    cov += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2;
  }
  return cov / Math.sqrt(va * vb);
}

export function versusBenchmark(fund: Point[], bench: Point[], rf: number) {
  const [f, b] = alignSeries([fund, bench]);
  if (f.length < 30) return null;
  const rf_ = dailyReturns(f), rb = dailyReturns(b);
  const mf = mean(rf_), mb = mean(rb);
  let cov = 0, varB = 0;
  for (let i = 0; i < rb.length; i++) { cov += (rf_[i] - mf) * (rb[i] - mb); varB += (rb[i] - mb) ** 2; }
  const beta = cov / varB;
  const days = f[f.length - 1].d - f[0].d;
  const cf = cagr(f[0].v, f[f.length - 1].v, days);
  const cb = cagr(b[0].v, b[b.length - 1].v, days);
  const active = rf_.map((x, i) => x - rb[i]);
  const trackingError = stdev(active) * Math.sqrt(periodsPerYear(f));

  const fm = monthlyReturns(f);
  const bm = new Map(monthlyReturns(b).map((x) => [`${x.y}-${x.m}`, x.v]));
  const capture = (up: boolean) => {
    const pairs = fm
      .map((x) => [x.v, bm.get(`${x.y}-${x.m}`)] as const)
      .filter((p): p is readonly [number, number] => p[1] !== undefined && (up ? p[1] > 0 : p[1] < 0));
    if (!pairs.length) return NaN;
    const geo = (i: 0 | 1) => Math.pow(pairs.reduce((a, p) => a * (1 + p[i]), 1), 1 / pairs.length) - 1;
    return geo(0) / geo(1);
  };
  return {
    from: f[0].d, to: f[f.length - 1].d, fundCagr: cf, benchCagr: cb, beta,
    alpha: cf - (rf + beta * (cb - rf)),
    correlation: correlation(rf_, rb),
    trackingError,
    informationRatio: (cf - cb) / trackingError,
    upCapture: capture(true), downCapture: capture(false),
  };
}

/** Fall and recovery of one fund inside a market-stress window. */
export function windowFall(s: Point[], from: number, to: number) {
  const before = onOrBefore(s, from);
  if (!before || from - before.d > 15) return null;
  const inside = s.filter((p) => p.d >= from && p.d <= to);
  if (inside.length < 2) return null;
  let peak = before, bestPeak = before, trough = before, depth = 0;
  for (const p of inside) {
    if (p.v > peak.v) peak = p;
    const dd = p.v / peak.v - 1;
    if (dd < depth) { depth = dd; bestPeak = peak; trough = p; }
  }
  const recovery = depth < 0 ? s.find((p) => p.d > trough.d && p.v >= bestPeak.v) ?? null : null;
  return { depth, peak: bestPeak, trough, recovery };
}
