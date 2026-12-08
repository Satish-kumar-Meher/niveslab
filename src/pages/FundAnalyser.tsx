import { useMemo, useState } from 'react';
import { Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { FundPicker, FundSearch } from '../components/FundPicker';
import { Bars, Lines } from '../components/charts';
import { Empty, ErrorBox, Loading, Note, NumberField, PageHeader, Panel, Segmented, Stats, Table } from '../components/ui';
import { useCodes, useFund, useStored } from '../lib/hooks';
import { addMonths, downsample, slice } from '../lib/finance/series';
import { calendarReturns, cagr, monthlyReturns, trailingReturns } from '../lib/finance/returns';
import { drawdownSeries, riskStats, versusBenchmark } from '../lib/finance/risk';
import { Fund, shortName } from '../lib/data/mfapi';
import { date, downloadCsv, dayToIso, fixed, pct, signedPct, tone } from '../lib/format';

const RANGES = [{ value: 12, label: '1Y' }, { value: 36, label: '3Y' }, { value: 60, label: '5Y' }, { value: 120, label: '10Y' }, { value: 0, label: 'All' }];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function FundAnalyser() {
  const [codes, setCodes] = useCodes(1);
  const { data, isLoading, error, refetch } = useFund(codes[0]);
  const [watch] = useStored<{ code: number; name: string }[]>('watchlist', []);
  return (
    <>
      <PageHeader title="Fund analyser" intro="Pick a scheme to see its full NAV record, returns over every period, and how much risk it took to earn them." />
      <FundPicker codes={codes} onChange={setCodes} max={1} />
      {!codes.length && (
        <Empty title="Search for a fund to begin">
          {watch.length > 0 && (
            <>
              <p className="mb-2">Your watchlist:</p>
              <ul className="flex flex-wrap justify-center gap-2">
                {watch.map((w) => <li key={w.code}><Link className="btn" to={`/funds?funds=${w.code}`}>{w.name}</Link></li>)}
              </ul>
            </>
          )}
        </Empty>
      )}
      {isLoading && <Loading />}
      {error && <ErrorBox message={error.message} onRetry={() => refetch()} />}
      {data && <Report key={data.code} fund={data} />}
    </>
  );
}

function Report({ fund }: { fund: Fund }) {
  const s = fund.series;
  const first = s[0], last = s[s.length - 1];
  const [range, setRange] = useState(36);
  const [rf, setRf] = useState(6.5);
  const [benchCode, setBenchCode] = useState<number>();
  const bench = useFund(benchCode);
  const [watch, setWatch] = useStored<{ code: number; name: string }[]>('watchlist', []);
  const watched = watch.some((w) => w.code === fund.code);

  const view = useMemo(() => (range ? slice(s, addMonths(last.d, -range), last.d) : s), [s, range, last.d]);
  const risk = useMemo(() => riskStats(view, rf / 100), [view, rf]);
  const trailing = useMemo(() => trailingReturns(s), [s]);
  const years = useMemo(() => calendarReturns(s), [s]);
  const heat = useMemo(() => {
    const m = new Map<number, (number | undefined)[]>();
    for (const r of monthlyReturns(s)) {
      if (!m.has(r.y)) m.set(r.y, Array(12).fill(undefined));
      m.get(r.y)![r.m - 1] = r.v;
    }
    return [...m].sort((a, b) => b[0] - a[0]);
  }, [s]);
  const versus = useMemo(
    () => (bench.data ? versusBenchmark(view, slice(bench.data.series, view[0].d, last.d), rf / 100) : null),
    [bench.data, view, last.d, rf],
  );
  const change = s.length > 1 ? last.v / s[s.length - 2].v - 1 : 0;

  return (
    <>
      <Panel>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-2xl">{shortName(fund.meta.scheme_name)}</h2>
            <p className="text-sm text-sub">{fund.meta.fund_house}. {fund.meta.scheme_category}</p>
            <p className="text-sm text-sub">NAV history from {date(first.d)}. Scheme code {fund.code}</p>
          </div>
          <div className="text-right">
            <p className="num text-3xl font-semibold">₹{last.v.toFixed(4)}</p>
            <p className="text-sm"><span className={tone(change)}>{signedPct(change)}</span> <span className="text-sub">on {date(last.d)}</span></p>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button className="btn" aria-pressed={watched}
            onClick={() => setWatch(watched ? watch.filter((w) => w.code !== fund.code) : [...watch, { code: fund.code, name: shortName(fund.meta.scheme_name) }])}>
            <Star className={`h-4 w-4 ${watched ? 'fill-current text-accent' : ''}`} aria-hidden /> {watched ? 'On watchlist' : 'Add to watchlist'}
          </button>
          <Link className="btn" to={`/sip-backtest?funds=${fund.code}`}>Backtest a SIP</Link>
          <Link className="btn" to={`/rolling-returns?funds=${fund.code}`}>Rolling returns</Link>
          <Link className="btn" to={`/compare?funds=${fund.code}`}>Compare</Link>
          <button className="btn" onClick={() => downloadCsv(`nav-${fund.code}.csv`, [['Date', 'NAV'], ...s.map((p) => [dayToIso(p.d), p.v])])}>Download NAV CSV</button>
        </div>
      </Panel>

      <Stats items={[
        ...trailing.map((t) => ({ label: `${t.label}${t.annualised ? ' a year' : ''}`, value: signedPct(t.value), tone: tone(t.value) })),
        { label: 'Since first NAV', value: signedPct(cagr(first.v, last.v, last.d - first.d)), hint: 'CAGR' },
      ]} />

      <Panel title="NAV" action={<Segmented label="Time range" value={range} onChange={setRange} options={RANGES} />}>
        <Lines data={downsample(view)} area series={[{ key: 'v', name: 'NAV' }]} format={(v) => `₹${v.toFixed(v < 100 ? 2 : 0)}`} />
        <h2 className="mb-2 mt-5">Fall from the previous peak</h2>
        <Lines height={170} area data={downsample(drawdownSeries(view), 600)} series={[{ key: 'v', name: 'Drawdown', color: 'rgb(var(--down))' }]} format={(v) => pct(v, 1)} />
      </Panel>

      <Panel title="Risk over the selected range" action={<div className="w-44"><NumberField label="Risk-free rate" suffix="%" value={rf} onChange={setRf} max={20} step={0.1} /></div>}>
        {risk ? (
          <Stats items={[
            { label: 'CAGR', value: pct(risk.cagr) },
            { label: 'Volatility', value: pct(risk.volatility), hint: 'Annualised standard deviation' },
            { label: 'Sharpe ratio', value: fixed(risk.sharpe), hint: 'Excess return per unit of volatility' },
            { label: 'Sortino ratio', value: fixed(risk.sortino), hint: 'Counts only downside moves' },
            { label: 'Worst drawdown', value: pct(risk.maxDrawdown), tone: 'text-down' },
            { label: 'Calmar ratio', value: fixed(risk.calmar), hint: 'CAGR over worst drawdown' },
            { label: 'Positive months', value: pct(risk.positiveMonths, 0) },
            { label: 'Best / worst month', value: `${pct(risk.bestMonth, 1)} / ${pct(risk.worstMonth, 1)}` },
          ]} />
        ) : <p className="text-sub">At least 30 NAVs are needed.</p>}
      </Panel>

      <Panel title="Against a benchmark">
        <FundSearch label="Choose an index fund to stand in for the benchmark, e.g. Nifty 50 index" onPick={(h) => setBenchCode(h.schemeCode)} />
        {bench.isLoading && <p className="mt-3 text-sub">Loading benchmark</p>}
        {bench.error && <p className="mt-3 text-down">{bench.error.message}</p>}
        {versus && bench.data && (
          <div className="mt-4">
            <p className="mb-2 text-sm text-sub">Compared with {shortName(bench.data.meta.scheme_name)}, {date(versus.from)} to {date(versus.to)}.</p>
            <Stats items={[
              { label: 'Fund / benchmark CAGR', value: `${pct(versus.fundCagr, 1)} / ${pct(versus.benchCagr, 1)}` },
              { label: 'Alpha', value: signedPct(versus.alpha), hint: "Jensen's alpha", tone: tone(versus.alpha) },
              { label: 'Beta', value: fixed(versus.beta) },
              { label: 'Correlation', value: fixed(versus.correlation) },
              { label: 'Tracking error', value: pct(versus.trackingError) },
              { label: 'Information ratio', value: fixed(versus.informationRatio) },
              { label: 'Up capture', value: pct(versus.upCapture, 0) },
              { label: 'Down capture', value: pct(versus.downCapture, 0), hint: 'Lower is better' },
            ]} />
            <Note>An index fund carries expenses and tracking error, so it is a close stand-in for the index, not the index itself.</Note>
          </div>
        )}
      </Panel>

      <Panel title="Calendar year returns">
        <Bars signed x="year" format={(v) => pct(v, 0)} series={[{ key: 'v', name: 'Return' }]}
          data={years.map((y) => ({ year: `${y.year}${y.partial ? '*' : ''}`, v: y.v }))} />
        <Note>* Part of a year only.</Note>
      </Panel>

      <Panel title="Monthly returns">
        <Table caption="Monthly returns by year">
          <thead><tr><th scope="col">Year</th>{MONTHS.map((m) => <th key={m} scope="col">{m}</th>)}</tr></thead>
          <tbody>
            {heat.map(([year, row]) => (
              <tr key={year}>
                <td className="num">{year}</td>
                {row.map((v, i) => (
                  <td key={i} className="num !px-2" style={v === undefined ? undefined : { background: `rgb(var(--${v >= 0 ? 'up' : 'down'}) / ${Math.min(0.4, Math.abs(v) * 4)})` }}>
                    {v === undefined ? '' : (v * 100).toFixed(1)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </Table>
        <Note>Percent change from one month-end NAV to the next.</Note>
      </Panel>
    </>
  );
}
