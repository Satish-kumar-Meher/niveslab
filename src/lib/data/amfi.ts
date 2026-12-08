export type AmfiScheme = { code: number; name: string; nav: number; date: string; category: string; amc: string };

/**
 * Parses AMFI's NAVAll.txt. Category headers look like "Open Ended Schemes(Equity Scheme - Large Cap Fund)",
 * AMC names are bare lines, and data rows are semicolon separated. Columns are located from the header row.
 */
export function parseNavAll(text: string): AmfiScheme[] {
  const out: AmfiScheme[] = [];
  let category = '', amc = '';
  let col = { code: 0, name: 3, nav: 4, date: 5 };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^scheme code;/i.test(line)) {
      const h = line.toLowerCase().split(';').map((x) => x.trim());
      const find = (t: string, d: number) => { const i = h.findIndex((x) => x.includes(t)); return i < 0 ? d : i; };
      col = { code: 0, name: find('scheme name', 3), nav: find('net asset value', 4), date: find('date', 5) };
      continue;
    }
    if (line.includes(';')) {
      const f = line.split(';');
      const code = Number(f[col.code]), nav = Number(f[col.nav]);
      if (code && f[col.name] && Number.isFinite(nav) && nav > 0)
        out.push({ code, name: f[col.name].trim(), nav, date: (f[col.date] ?? '').trim(), category, amc });
      continue;
    }
    const header = line.match(/schemes?\s*\((.*)\)\s*$/i);
    if (header) category = header[1].trim();
    else amc = line;
  }
  return out;
}

export async function fetchAmfiSchemes(signal?: AbortSignal): Promise<AmfiScheme[]> {
  const res = await fetch('/amfi/NAVAll.txt', { signal });
  if (!res.ok) throw new Error(`AMFI NAV file returned ${res.status}.`);
  const list = parseNavAll(await res.text());
  if (!list.length) throw new Error('The AMFI NAV file could not be read.');
  return list;
}

export const CATEGORIES = [
  'Large Cap Fund', 'Large & Mid Cap Fund', 'Mid Cap Fund', 'Small Cap Fund', 'Flexi Cap Fund', 'Multi Cap Fund',
  'Focused Fund', 'ELSS', 'Value Fund', 'Contra Fund', 'Index Funds', 'Aggressive Hybrid Fund',
  'Balanced Advantage', 'Multi Asset Allocation', 'Liquid Fund', 'Short Duration Fund', 'Corporate Bond Fund', 'Gilt Fund',
];

export function inCategory(schemeCategory: string, wanted: string): boolean {
  const c = schemeCategory.toLowerCase(), w = wanted.toLowerCase();
  // AMFI labels a category "Equity Scheme - Mid Cap Fund"; match the part after the dash exactly.
  const tail = c.split(' - ').pop() ?? c;
  if (w === 'balanced advantage') return /balanced advantage|dynamic asset/.test(tail);
  return tail === w || tail === w.replace(/ fund$/, '') || (w === 'elss' && tail.includes('elss'));
}
