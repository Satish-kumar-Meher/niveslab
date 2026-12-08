import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Upload } from 'lucide-react';
import { Bars } from '../components/charts';
import { Empty, ErrorBox, Note, PageHeader, Panel, Select, Stats, Table } from '../components/ui';
import { DEMO_PORTFOLIOS, Portfolio, readPortfolioFile } from '../lib/data/holdings';
import { concentration, portfolioOverlap } from '../lib/finance/overlap';
import { useStored } from '../lib/hooks';
import { downloadCsv, fixed } from '../lib/format';

const w = (v: number) => `${v.toFixed(2)}%`;

function useLibrary() {
  const [saved, setSaved] = useStored<Portfolio[]>('disclosures', []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function add(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true); setError('');
    const next = new Map(saved.map((p) => [p.id, p]));
    for (const file of files) {
      try { (await readPortfolioFile(file)).forEach((p) => next.set(p.id, p)); }
      catch (e) { setError(`${file.name}: ${(e as Error).message}`); }
    }
    setSaved([...next.values()]);
    setBusy(false);
  }
  const panel = (
    <Panel title="Your portfolio files">
      <p className="max-w-3xl text-sm text-sub">
        Fund houses publish each scheme's holdings every month on their websites (start from{' '}
        <a className="underline" href="https://www.amfiindia.com/online-center/portfolio-disclosure" target="_blank" rel="noreferrer">AMFI's portfolio disclosure page</a>).
        Download the Excel file and import it here. It is read in your browser and never uploaded.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <label className="btn-primary cursor-pointer focus-within:ring-2">
          <Upload className="h-4 w-4" aria-hidden /> {busy ? 'Reading file' : 'Import .xlsx or .csv'}
          <input type="file" className="sr-only" accept=".xlsx,.csv" multiple onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
        </label>
        {saved.length > 0 && <button className="btn" onClick={() => window.confirm(`Remove all ${saved.length} imported schemes?`) && setSaved([])}>Remove imported schemes</button>}
      </div>
      <p className="mt-2 text-sm text-sub">{saved.length ? `${saved.length} ${saved.length === 1 ? 'scheme' : 'schemes'} imported.` : 'Showing two invented demo funds until you import a file.'}</p>
      {error && <div className="mt-3"><ErrorBox message={error} /></div>}
    </Panel>
  );
  return { list: saved.length ? saved : DEMO_PORTFOLIOS, demo: !saved.length, panel };
}
const options = (list: Portfolio[]) => list.map((p) => ({ value: p.id, label: `${p.name} (${p.source})` }));

export function HoldingsExplorer() {
  const { list, demo, panel } = useLibrary();
  const [id, setId] = useState('');
  const current = list.find((p) => p.id === id) ?? list[0];
  const c = concentration(current.holdings);
  return (
    <>
      <PageHeader title="Holdings explorer" intro="See what a scheme owns, how its money is spread across sectors, and how concentrated it is.">
        <Link className="btn" to="/overlap">Check overlap</Link>
      </PageHeader>
      {panel}
      <Select label="Scheme" value={current.id} onChange={setId} options={options(list)} />
      {demo && <p role="note" className="rounded-lg border border-line bg-muted p-3 text-sm">Demo data: these companies and weights are invented.</p>}
      <Stats items={[
        { label: 'Securities', value: String(c.count) }, { label: 'Listed weight', value: w(c.total), hint: 'The rest is cash and other items' },
        { label: 'Top 10 weight', value: w(c.top10) }, { label: 'Effective holdings', value: fixed(c.effectiveStocks, 1), hint: 'Inverse Herfindahl index' },
      ]} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel title="Top 10 holdings">
          <Bars horizontal x="name" height={380} format={(v) => `${v.toFixed(1)}%`} series={[{ key: 'weight', name: 'Weight' }]} data={c.holdings.slice(0, 10).map((h) => ({ name: h.name.slice(0, 18), weight: h.weight }))} />
        </Panel>
        <Panel title="Sector or rating mix">
          <Bars horizontal x="name" height={380} format={(v) => `${v.toFixed(1)}%`} series={[{ key: 'weight', name: 'Weight', color: 'var(--s3)' }]} data={c.sectors.slice(0, 12).map((h) => ({ name: h.name.slice(0, 18), weight: h.weight }))} />
        </Panel>
      </div>
      <Panel title="All holdings" action={<button className="btn" onClick={() => downloadCsv('holdings.csv', [['Name of Instrument', 'ISIN', 'Industry', '% to NAV'], ...c.holdings.map((h) => [h.name, h.isin, h.sector, h.weight])])}>Download CSV</button>}>
        <div className="max-h-[480px] overflow-auto">
          <Table caption="All holdings">
            <thead><tr><th scope="col">Security</th><th>Sector or rating</th><th>ISIN</th><th>Weight</th></tr></thead>
            <tbody>{c.holdings.map((h) => <tr key={h.isin || h.name}><td className="!whitespace-normal">{h.name}</td><td>{h.sector || '–'}</td><td className="num">{h.isin || '–'}</td><td className="num">{w(h.weight)}</td></tr>)}</tbody>
          </Table>
        </div>
      </Panel>
    </>
  );
}

export function Overlap() {
  const { list, demo, panel } = useLibrary();
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const pa = list.find((p) => p.id === a) ?? list[0];
  const pb = list.find((p) => p.id === b) ?? list[1] ?? list[0];
  const r = portfolioOverlap(pa.holdings, pb.holdings);
  return (
    <>
      <PageHeader title="Portfolio overlap" intro="Two funds with different names can own much the same shares. Overlap adds up the smaller weight of every shared security." />
      {panel}
      <div className="grid gap-3 md:grid-cols-2">
        <Select label="First scheme" value={pa.id} onChange={setA} options={options(list)} />
        <Select label="Second scheme" value={pb.id} onChange={setB} options={options(list)} />
      </div>
      {demo && <p role="note" className="rounded-lg border border-line bg-muted p-3 text-sm">Demo data: these companies and weights are invented.</p>}
      {pa.id === pb.id ? <Empty title="Choose two different schemes">Import at least two schemes to compare them.</Empty> : (
        <>
          <Stats items={[
            { label: 'Overlap', value: w(r.overlap) }, { label: 'Shared securities', value: String(r.common.length) },
            { label: 'Only in first', value: String(r.onlyA.length) }, { label: 'Only in second', value: String(r.onlyB.length) },
          ]} />
          <Panel title="Shared securities" action={<button className="btn" onClick={() => downloadCsv('overlap.csv', [['Security', pa.name, pb.name, 'Overlap'], ...r.common.map((c) => [c.name, c.a, c.b, c.min])])}>Download CSV</button>}>
            {r.common.length ? (
              <>
                <Bars x="name" format={(v) => `${v.toFixed(1)}%`} series={[{ key: 'a', name: 'First scheme' }, { key: 'b', name: 'Second scheme' }]} data={r.common.slice(0, 10).map((c) => ({ name: c.name.slice(0, 12), a: c.a, b: c.b }))} />
                <Table caption="Shared securities">
                  <thead><tr><th scope="col">Security</th><th>First</th><th>Second</th><th>Counts toward overlap</th></tr></thead>
                  <tbody>{r.common.map((c) => <tr key={c.name}><td className="!whitespace-normal">{c.name}</td><td className="num">{w(c.a)}</td><td className="num">{w(c.b)}</td><td className="num">{w(c.min)}</td></tr>)}</tbody>
                </Table>
              </>
            ) : <p className="text-sub">No shared securities.</p>}
            <Note>Compare files from the same month. Securities are matched by ISIN, or by name where a file has none.</Note>
          </Panel>
        </>
      )}
    </>
  );
}
