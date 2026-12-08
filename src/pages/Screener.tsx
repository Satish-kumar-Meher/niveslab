import { useRef, useState } from 'react';
import { useQueryClient, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Empty, ErrorBox, Note, NumberField, PageHeader, Panel, Segmented, Select, Table } from '../components/ui';
import { CATEGORIES, fetchAmfiSchemes, inCategory } from '../lib/data/amfi';
import { Plan, fetchFund, matchesPlan, searchSchemes, shortName } from '../lib/data/mfapi';
import { rollingReturns, summarise, trailingReturns } from '../lib/finance/returns';
import { riskStats } from '../lib/finance/risk';
import { addMonths, slice } from '../lib/finance/series';
import { downloadCsv, fixed, pct, today, tone } from '../lib/format';

type Row = {
  code: number; name: string; r1: number | null; r3: number | null; r5: number | null;
  vol: number; sharpe: number; sortino: number; mdd: number; consistency: number; score: number;
};
const COLS: { key: keyof Row; label: string; lowerBetter?: boolean; format: (v: number | null) => string }[] = [
  { key: 'score', label: 'Score', format: (v) => fixed(v, 0) },
  { key: 'r1', label: '1Y', format: pct }, { key: 'r3', label: '3Y a year', format: pct }, { key: 'r5', label: '5Y a year', format: pct },
  { key: 'vol', label: 'Volatility', lowerBetter: true, format: pct }, { key: 'sharpe', label: 'Sharpe', format: fixed },
  { key: 'sortino', label: 'Sortino', format: fixed }, { key: 'mdd', label: 'Worst fall', format: pct },
  { key: 'consistency', label: '1Y windows above 0%', format: (v) => pct(v, 0) },
];

/** Percentile rank (0 worst to 1 best) within the screened set. */
const rank = (all: number[], v: number) => (all.length < 2 ? 0.5 : all.filter((x) => x < v).length / (all.length - 1));
function score(rows: Row[]): Row[] {
  const parts: [(r: Row) => number | null, number][] = [
    [(r) => r.r3, 0.3], [(r) => r.sharpe, 0.25], [(r) => r.sortino, 0.15], [(r) => r.mdd, 0.15], [(r) => r.consistency, 0.15],
  ];
  return rows.map((row) => {
    let total = 0, weight = 0;
    for (const [get, w] of parts) {
      const v = get(row);
      if (v === null || !Number.isFinite(v)) continue;
      total += w * rank(rows.map(get).filter((x): x is number => x !== null && Number.isFinite(x)), v);
      weight += w;
    }
    return { ...row, score: weight ? (total / weight) * 100 : 0 };
  });
}

export default function Screener() {
  const client = useQueryClient();
  const [category, setCategory] = useState('Flexi Cap Fund');
  const [plan, setPlan] = useState<Plan>('direct');
  const [rf, setRf] = useState(6.5);
  const [rows, setRows] = useState<Row[]>([]);
  const [progress, setProgress] = useState<[number, number] | null>(null);
  const [message, setMessage] = useState('');
  const [sort, setSort] = useState<keyof Row>('score');
  const [ran, setRan] = useState('');
  const run = useRef(0);
  const amfi = useQuery({ queryKey: ['amfi'], queryFn: ({ signal }) => fetchAmfiSchemes(signal), staleTime: 6 * 3_600_000, retry: false });

  async function screen() {
    const id = ++run.current;
    setRows([]); setMessage(''); setProgress([0, 0]); setRan('');
    try {
      let universe: { code: number; name: string }[];
      let source = 'AMFI category list';
      if (amfi.data) {
        universe = amfi.data.filter((s) => inCategory(s.category, category) && matchesPlan(s.name, plan));
      } else {
        // Without the AMFI file, fall back to name search; the category is then confirmed from each fund's metadata.
        source = 'MFapi name search (AMFI file unavailable, so some funds may be missing)';
        const hits = await searchSchemes(category.replace(/ Fund$/, ''));
        universe = hits.filter((h) => matchesPlan(h.schemeName, plan)).map((h) => ({ code: h.schemeCode, name: h.schemeName }));
      }
      const capped = universe.slice(0, 150);
      let done = 0, failed = 0, next = 0;
      const out: Row[] = [];
      setProgress([0, capped.length]);
      const worker = async () => {
        while (next < capped.length && run.current === id) {
          const s = capped[next++];
          try {
            const f = await client.fetchQuery({ queryKey: ['fund', s.code], queryFn: ({ signal }) => fetchFund(s.code, signal), staleTime: 3_600_000 });
            const last = f.series[f.series.length - 1];
            const recent = today() - last.d <= 15; // drop closed or merged schemes
            const categoryOk = amfi.data ? true : inCategory(f.meta.scheme_category, category);
            const window = slice(f.series, addMonths(last.d, -36), last.d);
            const risk = riskStats(window, rf / 100);
            if (recent && categoryOk && risk && last.d - f.series[0].d >= 365) {
              const t = Object.fromEntries(trailingReturns(f.series).map((x) => [x.label, x.value]));
              out.push({
                code: s.code, name: shortName(f.meta.scheme_name), r1: t['1Y'], r3: t['3Y'], r5: t['5Y'],
                vol: risk.volatility, sharpe: risk.sharpe, sortino: risk.sortino, mdd: risk.maxDrawdown,
                consistency: 1 - summarise(rollingReturns(window, 12).map((p) => p.v), 0).negativeShare, score: 0,
              });
            }
          } catch { failed++; }
          if (run.current === id) setProgress([++done, capped.length]);
        }
      };
      await Promise.all(Array.from({ length: 4 }, worker));
      if (run.current !== id) return;
      setRows(score(out));
      setRan(`${category}, ${plan} growth plans. Universe: ${source}.`);
      setMessage([
        !out.length ? 'No funds with at least a year of current history were found.' : '',
        failed ? `${failed} funds failed to load and are left out. Run again to retry them.` : '',
        universe.length > capped.length ? `Showing the first ${capped.length} of ${universe.length} schemes.` : '',
      ].filter(Boolean).join(' '));
    } catch (e) {
      if (run.current === id) setMessage((e as Error).message === 'Failed to fetch' ? 'Could not reach MFapi.in. Check your connection.' : (e as Error).message);
    }
    if (run.current === id) setProgress(null);
  }

  const col = COLS.find((c) => c.key === sort)!;
  const sorted = [...rows].sort((a, b) => {
    const x = a[sort] as number | null, y = b[sort] as number | null;
    if (x === null) return 1;
    if (y === null) return -1;
    return col.lowerBetter ? x - y : y - x;
  });

  return (
    <>
      <PageHeader title="Fund screener" intro="Rank the funds of one category on return, risk and consistency. Histories are downloaded when you run the screen." />
      <div className="panel flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1"><Select label="Category" value={category} onChange={setCategory} options={CATEGORIES.map((c) => ({ value: c, label: c }))} /></div>
        <Segmented label="Plan type" value={plan} onChange={setPlan} options={[{ value: 'direct', label: 'Direct' }, { value: 'regular', label: 'Regular' }]} />
        <div className="w-40"><NumberField label="Risk-free rate" suffix="%" value={rf} onChange={setRf} max={20} step={0.1} /></div>
        <button className="btn-primary" onClick={screen} disabled={!!progress || amfi.isLoading}>{amfi.isLoading ? 'Loading fund list' : 'Run screen'}</button>
      </div>
      {progress && (
        <div className="panel" role="status">
          <p className="mb-2 text-sm">Analysed {progress[0]} of {progress[1]} funds</p>
          <progress className="h-2 w-full accent-[rgb(var(--accent))]" value={progress[0]} max={progress[1] || 1} />
        </div>
      )}
      {message && <ErrorBox message={message} />}
      {!rows.length && !progress && !message && <Empty title="Pick a category and run the screen" />}
      {rows.length > 0 && (
        <Panel title={`${rows.length} funds`} action={
          <button className="btn" onClick={() => downloadCsv('screen.csv', [['Fund', 'Code', ...COLS.map((c) => c.label)], ...sorted.map((r) => [r.name, r.code, ...COLS.map((c) => (r[c.key] ?? '') as number)])])}>Download CSV</button>
        }>
          <p className="mb-2 text-sm text-sub">{ran}</p>
          <Table caption="Screener results">
            <thead>
              <tr>
                <th scope="col">Fund</th>
                {COLS.map((c) => (
                  <th key={c.key} scope="col" aria-sort={sort === c.key ? (c.lowerBetter ? 'ascending' : 'descending') : 'none'}>
                    <button className={`min-h-9 ${sort === c.key ? 'font-semibold text-fg underline underline-offset-4' : ''}`} onClick={() => setSort(c.key)}>{c.label}</button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.code}>
                  <td className="max-w-72 !whitespace-normal"><Link className="underline-offset-4 hover:underline" to={`/funds?funds=${r.code}`}>{r.name}</Link></td>
                  {COLS.map((c) => <td key={c.key} className={`num ${['r1', 'r3', 'r5'].includes(c.key) ? tone(r[c.key] as number) : ''}`}>{c.format(r[c.key] as number | null)}</td>)}
                </tr>
              ))}
            </tbody>
          </Table>
          <Note>
            Risk measures and consistency use the last 3 years, or the whole record for younger funds, so compare young funds with care. Score is a
            percentile rank within this list: 3Y return 30%, Sharpe 25%, Sortino 15%, worst fall 15%, consistency 15%. Missing measures are re-weighted.
            It describes the past and is not a recommendation.
          </Note>
        </Panel>
      )}
    </>
  );
}
