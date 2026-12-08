import type { Holding } from '../finance/overlap';

export type Portfolio = { id: string; name: string; source: string; holdings: Holding[] };
export type Cell = string | number | boolean | Date | null | undefined;

const ISIN = /^IN[A-Z0-9]{10}$|^[A-Z]{2}[A-Z0-9]{9}\d$/;
const text = (c: Cell) => (c == null ? '' : String(c).trim());
const num = (c: Cell) => {
  if (typeof c === 'number') return c;
  const s = text(c).replace(/[,%\s]/g, '');
  return s === '' ? NaN : Number(s);
};

/**
 * Reads one sheet of an AMC monthly portfolio disclosure. Layouts differ between fund houses,
 * so the header row is located by its column titles instead of by position.
 */
export function parsePortfolioSheet(rows: Cell[][]): Holding[] {
  let head = -1;
  const col = { name: -1, isin: -1, sector: -1, weight: -1, value: -1, qty: -1 };
  for (let r = 0; r < Math.min(rows.length, 60); r++) {
    const h = (rows[r] ?? []).map((c) => text(c).toLowerCase());
    const find = (re: RegExp) => h.findIndex((x) => re.test(x));
    const name = find(/name of (the )?(instrument|issuer|security)|^instrument|company|security name|^name$/);
    const weight = find(/%.*(nav|net asset|aum)|% ?to|^weight|% of/);
    if (name >= 0 && weight >= 0) {
      head = r;
      Object.assign(col, {
        name, weight, isin: find(/isin/), sector: find(/industry|sector|rating/),
        value: find(/market.*value|fair value|exposure/), qty: find(/quantity|^qty/),
      });
      break;
    }
  }
  if (head < 0) return [];
  const out: Holding[] = [];
  for (const row of rows.slice(head + 1)) {
    const name = text(row?.[col.name]);
    const isin = col.isin >= 0 ? text(row?.[col.isin]).toUpperCase() : '';
    const weight = num(row?.[col.weight]);
    if (!name || !Number.isFinite(weight)) continue;
    // Summary rows have no ISIN. A real company can have "Total" in its name, so match the label only at the start or end.
    if (!ISIN.test(isin) && /^(sub[\s-]*|grand\s+)?total\b|\btotal$|^net (assets|current|receivable)/i.test(name)) continue;
    // With an ISIN column, only rows carrying a real ISIN are securities.
    if (col.isin >= 0 && !ISIN.test(isin)) continue;
    out.push({
      name, isin, weight,
      sector: col.sector >= 0 ? text(row[col.sector]) : '',
      value: col.value >= 0 && Number.isFinite(num(row[col.value])) ? num(row[col.value]) : undefined,
      quantity: col.qty >= 0 && Number.isFinite(num(row[col.qty])) ? num(row[col.qty]) : undefined,
    });
  }
  // Excel percentage cells arrive as fractions (0.0825 = 8.25%).
  const sum = out.reduce((s, h) => s + h.weight, 0);
  if (out.length && sum <= 1.5 && Math.max(...out.map((h) => h.weight)) <= 1) out.forEach((h) => (h.weight *= 100));
  return out;
}

export function parseCsv(input: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const src = input.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell.replace(/\r$/, '')); rows.push(row); }
  return rows;
}

export async function readPortfolioFile(file: File): Promise<Portfolio[]> {
  const base = file.name.replace(/\.[^.]+$/, '');
  let sheets: { name: string; rows: Cell[][] }[];
  if (/\.csv$/i.test(file.name)) sheets = [{ name: base, rows: parseCsv(await file.text()) }];
  else if (/\.xlsx$/i.test(file.name)) {
    const { default: readXlsx } = await import('read-excel-file/browser');
    sheets = (await readXlsx(file)).map((s) => ({ name: s.sheet, rows: s.data as Cell[][] }));
  } else throw new Error('Use an .xlsx or .csv file. Open older .xls files in Excel and save them as .xlsx first.');

  const found = sheets
    .map((s) => {
      // AMC workbooks name tabs with short codes; the scheme name is usually in the first rows.
      const title = s.rows.slice(0, 8).flat().map(text).find((x) => /fund|etf|scheme of/i.test(x) && x.length < 120);
      return { id: `${file.name}:${s.name}`, name: title ?? s.name, source: file.name, holdings: parsePortfolioSheet(s.rows) };
    })
    .filter((p) => p.holdings.length >= 3);
  if (!found.length) throw new Error('No holdings table found. The sheet needs a "Name of Instrument" column and a "% to NAV" column.');
  return found;
}

/** Invented companies, for trying the tools before importing a real disclosure. */
const demo = (id: string, name: string, rows: [string, string, number][]): Portfolio => ({
  id, name, source: 'Demo data (invented)',
  holdings: rows.map(([n, sector, weight]) => ({ name: n, sector, weight, isin: '' })),
});
export const DEMO_PORTFOLIOS: Portfolio[] = [
  demo('demo-a', 'Demo Fund Alpha (invented)', [
    ['Aster Bank', 'Banks', 9.2], ['Banyan Finance', 'Finance', 7.1], ['Cedar Software', 'IT', 6.8], ['Deodar Energy', 'Energy', 6.2],
    ['Ebony Motors', 'Auto', 5.4], ['Fig Pharma', 'Healthcare', 4.9], ['Gulmohar Cement', 'Materials', 4.1], ['Hibiscus Telecom', 'Telecom', 3.8],
    ['Indigo Foods', 'Consumer', 3.5], ['Jamun Power', 'Utilities', 3.0], ['Kadamba Chemicals', 'Materials', 2.6], ['Lotus Retail', 'Consumer', 2.2],
  ]),
  demo('demo-b', 'Demo Fund Beta (invented)', [
    ['Aster Bank', 'Banks', 6.5], ['Cedar Software', 'IT', 8.3], ['Fig Pharma', 'Healthcare', 6.0], ['Mahua Insurance', 'Finance', 5.8],
    ['Neem Defence', 'Industrials', 5.1], ['Ebony Motors', 'Auto', 4.4], ['Oleander Realty', 'Realty', 4.0], ['Indigo Foods', 'Consumer', 3.9],
    ['Palash Logistics', 'Industrials', 3.2], ['Quince Semiconductors', 'IT', 2.9], ['Jamun Power', 'Utilities', 1.8], ['Rohida Metals', 'Materials', 1.5],
  ]),
];
