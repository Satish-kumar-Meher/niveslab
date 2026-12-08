export type Flow = { d: number; amount: number };

/** Annualised money-weighted return (Actual/365). Money in is negative, money out positive. */
export function xirr(flows: Flow[]): number {
  if (!flows.some((f) => f.amount > 0) || !flows.some((f) => f.amount < 0)) return NaN;
  const t0 = Math.min(...flows.map((f) => f.d));
  if (flows.every((f) => f.d === t0)) return NaN;
  const npv = (r: number) => flows.reduce((a, f) => a + f.amount / Math.pow(1 + r, (f.d - t0) / 365), 0);
  return solve(npv);
}

/** IRR of equally spaced cash flows, index = period. */
export function irr(flows: number[]): number {
  if (!flows.some((f) => f > 0) || !flows.some((f) => f < 0)) return NaN;
  return solve((r) => flows.reduce((a, f, i) => a + f / Math.pow(1 + r, i), 0));
}

/** Brackets a sign change on a widening grid, then bisects. Robust where Newton diverges. */
function solve(f: (r: number) => number): number {
  const grid = [-0.9999, -0.99, -0.9, -0.7, -0.5, -0.3, -0.1, 0, 0.05, 0.1, 0.2, 0.35, 0.5, 1, 2, 5, 10, 100, 1000];
  let best: [number, number] | null = null;
  for (let i = 0; i < grid.length - 1; i++) {
    const a = f(grid[i]), b = f(grid[i + 1]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (a === 0) return grid[i];
    // Prefer the root closest to zero when several exist.
    if (a * b <= 0 && (!best || Math.abs(grid[i]) < Math.abs(best[0]))) best = [grid[i], grid[i + 1]];
  }
  if (!best) return NaN;
  let [lo, hi] = best;
  let flo = f(lo);
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (flo * fm <= 0) hi = mid;
    else { lo = mid; flo = fm; }
    if (hi - lo < 1e-10) break;
  }
  return (lo + hi) / 2;
}
