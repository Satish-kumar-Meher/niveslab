export type Holding = { isin: string; name: string; sector: string; weight: number; value?: number; quantity?: number };

const key = (h: Holding) => h.isin || h.name.toLowerCase().replace(/\b(ltd|limited)\b|[^a-z0-9]/g, '');
const merge = (list: Holding[]) => {
  const m = new Map<string, Holding>();
  for (const h of list) {
    const k = key(h), prev = m.get(k);
    m.set(k, prev ? { ...prev, weight: prev.weight + h.weight } : { ...h });
  }
  return m;
};

/** Overlap = sum over shared securities of the smaller of the two weights (weights in % of NAV). */
export function portfolioOverlap(a: Holding[], b: Holding[]) {
  const ma = merge(a), mb = merge(b);
  const common: { name: string; sector: string; a: number; b: number; min: number }[] = [];
  for (const [k, h] of ma) {
    const o = mb.get(k);
    if (o) common.push({ name: h.name, sector: h.sector, a: h.weight, b: o.weight, min: Math.max(0, Math.min(h.weight, o.weight)) });
  }
  common.sort((x, y) => y.min - x.min);
  return {
    overlap: common.reduce((s, c) => s + c.min, 0),
    common,
    onlyA: [...ma].filter(([k]) => !mb.has(k)).map(([, h]) => h).sort((x, y) => y.weight - x.weight),
    onlyB: [...mb].filter(([k]) => !ma.has(k)).map(([, h]) => h).sort((x, y) => y.weight - x.weight),
  };
}

export function concentration(list: Holding[]) {
  const sorted = [...merge(list).values()].sort((a, b) => b.weight - a.weight);
  const total = sorted.reduce((s, h) => s + h.weight, 0);
  const hhi = total > 0 ? sorted.reduce((s, h) => s + (h.weight / total) ** 2, 0) : NaN;
  const sectors = new Map<string, number>();
  for (const h of sorted) sectors.set(h.sector || 'Unclassified', (sectors.get(h.sector || 'Unclassified') ?? 0) + h.weight);
  return {
    count: sorted.length, total,
    top10: sorted.slice(0, 10).reduce((s, h) => s + h.weight, 0),
    effectiveStocks: 1 / hhi,
    holdings: sorted,
    sectors: [...sectors].map(([name, weight]) => ({ name, weight })).sort((a, b) => b.weight - a.weight),
  };
}
