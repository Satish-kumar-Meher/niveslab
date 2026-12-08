import { Point, toDay } from '../finance/series';

const BASE = 'https://api.mfapi.in';

export type SchemeHit = { schemeCode: number; schemeName: string };
export type SchemeMeta = {
  fund_house: string; scheme_type: string; scheme_category: string; scheme_code: number; scheme_name: string;
  isin_growth?: string | null;
};
export type Fund = { code: number; meta: SchemeMeta; series: Point[] };

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(res.status === 429 ? 'MFapi.in is rate limiting requests. Wait a minute and retry.' : `MFapi.in returned ${res.status}.`);
  return res.json() as Promise<T>;
}

/** MFapi sends dd-mm-yyyy strings, newest first. Returns ascending, positive, unique dates. */
export function parseNavData(data: { date: string; nav: string }[]): Point[] {
  const byDay = new Map<number, number>();
  for (const row of data) {
    const [d, m, y] = row.date.split('-').map(Number);
    const v = Number(row.nav);
    if (d && m && y && Number.isFinite(v) && v > 0) byDay.set(toDay(y, m, d), v);
  }
  return [...byDay].map(([d, v]) => ({ d, v })).sort((a, b) => a.d - b.d);
}

export const searchSchemes = (q: string, signal?: AbortSignal) =>
  getJson<SchemeHit[]>(`${BASE}/mf/search?q=${encodeURIComponent(q)}`, signal);

export async function fetchFund(code: number, signal?: AbortSignal): Promise<Fund> {
  const json = await getJson<{ meta: SchemeMeta; data: { date: string; nav: string }[] }>(`${BASE}/mf/${code}`, signal);
  const series = parseNavData(json.data ?? []);
  if (!series.length || !json.meta?.scheme_name) throw new Error(`No NAV history for scheme ${code}.`);
  return { code, meta: json.meta, series };
}

export type Plan = 'direct' | 'regular';
export const isDirect = (name: string) => /\bdirect\b/i.test(name);
/** Growth option only. "Dividend Yield" is a fund category, not a payout option, so it is removed first. */
export function isGrowth(name: string): boolean {
  const n = name.replace(/dividend\s+yield/gi, '');
  return !/idcw|dividend|bonus|payout|reinvest/i.test(n);
}
export const matchesPlan = (name: string, plan: Plan) =>
  (plan === 'direct' ? isDirect(name) : !isDirect(name)) && isGrowth(name);
export const shortName = (name: string) =>
  name.replace(/\s*-?\s*\b(direct|regular)\b(\s+plan)?/gi, '').replace(/\s*-?\s*\bgrowth\b(\s+(option|plan))?/gi, '').replace(/\s*-\s*$/, '').trim();
