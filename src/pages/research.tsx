import { useMemo, useState } from 'react';
import { FundPicker } from '../components/FundPicker';
import { Bars, Lines } from '../components/charts';
import { DateField, Empty, ErrorBox, Loading, Note, NumberField, PageHeader, Panel, Segmented, Select, Stats, Table } from '../components/ui';
import { useCodes, useFunds } from '../lib/hooks';
import { Point, addMonths, downsample, isoToDay, onOrBefore, slice } from '../lib/finance/series';
import { absoluteReturn, cagr, calendarReturns, rollingReturns, summarise, trailingReturns } from '../lib/finance/returns';
import { alignSeries, correlation, dailyReturns, drawdownEpisodes, riskStats, windowFall } from '../lib/finance/risk';
import { Fund, shortName } from '../lib/data/mfapi';
import { date, dayToIso, downloadCsv, fixed, pct, signedPct, today, tone } from '../lib/format';

const label = (f: Fund) => shortName(f.meta.scheme_name);

/** Shared frame: fund selection, loading, error and empty states. */
export function useSelection(max: number) {
  const [codes, setCodes] = useCodes(max);
  const { funds, loading, error, retry } = useFunds(codes);
  const ready = codes.length > 0 && funds.length === codes.length;
  const frame = (
    <>
      <FundPicker codes={codes} onChange={setCodes} max={max} />
      {!codes.length && <Empty title="Choose a fund to begin">Search by fund house or scheme name above.</Empty>}
      {loading && <Loading />}
      {error && <ErrorBox message={error.message} onRetry={retry} />}
    </>
  );
  return { funds, ready, frame };
}

export function Compare() {
  const { funds, ready, frame } = useSelection(4);
  const [range, setRange] = useState(36);
  const [rf, setRf] = useState(6.5);
  const model = useMemo(() => {
    if (!ready) return null;
    const aligned = alignSeries(funds.map((f) => f.series));
    if (aligned[0].length < 30) return { short: true as const };
    const end = aligned[0][aligned[0].length - 1].d;
    const cut = range ? aligned.map((s) => slice(s, addMonths(end, -range), end)) : aligned;
    if (cut[0].length < 30) return { short: true as const };
    const growth = cut[0].map((p, i) => Object.fromEntries([['d', p.d], ...cut.map((s, k) => [`f${k}`, (s[i].v / s[0].v) * 100])]) as Record<string, number>);
    const rets = cut.map(dailyReturns);
    const years = new Map<number, Record<string, number | string>>();
    cut.forEach((s, k) => calendarReturns(s).forEach((y) => {
      years.set(y.year, { ...(years.get(y.year) ?? { year: String(y.year) }), [`f${k}`]: y.v });
    }));
    return {
      short: false as const, growth, from: cut[0][0].d, to: end,
      risk: cut.map((s) => riskStats(s, rf / 100)),
      corr: rets.map((a) => rets.map((b) => correlation(a, b))),
      years: [...years.values()],
    };
  }, [funds, ready, range, rf]);
  const series = funds.map((f, i) => ({ key: `f${i}`, name: label(f) }));
  const trailing = funds.map((f) => trailingReturns(f.series));
  const head = <tr><th scope="col">Measure</th>{funds.map((f) => <th key={f.code} scope="col" className="!whitespace-normal">{label(f)}</th>)}</tr>;

  return (
    <>
      <PageHeader title="Compare funds" intro="Put up to four funds side by side. Growth and risk use only the dates all of them share, so no fund gets an easier period." />
      {frame}
      {model?.short && <ErrorBox message="These funds share too little history in this range. Pick a longer range or different funds." />}
      {ready && (
        <div className="flex flex-wrap items-end gap-3">
          <Segmented label="Time range" value={range} onChange={setRange}
            options={[{ value: 12, label: '1Y' }, { value: 36, label: '3Y' }, { value: 60, label: '5Y' }, { value: 120, label: '10Y' }, { value: 0, label: 'All shared' }]} />
          <div className="w-44"><NumberField label="Risk-free rate" suffix="%" value={rf} onChange={setRf} max={20} step={0.1} /></div>
        </div>
      )}
      {model && !model.short && (
        <>
          <Panel title="Growth of ₹100">
            <p className="mb-2 text-sm text-sub">{date(model.from)} to {date(model.to)}</p>
            <Lines data={downsample(model.growth)} series={series} format={(v) => `₹${v.toFixed(0)}`} />
          </Panel>
          <Panel title="Trailing returns">
            <Table caption="Trailing returns">
              <thead>{head}</thead>
              <tbody>
                {trailing[0].map((t, i) => (
                  <tr key={t.label}>
                    <td>{t.label}{t.annualised ? ' (a year)' : ''}</td>
                    {trailing.map((tr, k) => <td key={k} className={`num ${tone(tr[i].value)}`}>{signedPct(tr[i].value)}</td>)}
                  </tr>
                ))}
              </tbody>
            </Table>
            <Note>Each column ends on that fund's latest NAV.</Note>
          </Panel>
          <Panel title="Risk on shared dates">
            <Table caption="Risk measures">
              <thead>{head}</thead>
              <tbody>
                {([['CAGR', 'cagr', pct], ['Volatility', 'volatility', pct], ['Sharpe', 'sharpe', fixed], ['Sortino', 'sortino', fixed],
                  ['Worst drawdown', 'maxDrawdown', pct], ['Calmar', 'calmar', fixed], ['Positive months', 'positiveMonths', pct]] as const).map(([name, key, f]) => (
                  <tr key={key}><td>{name}</td>{model.risk.map((r, k) => <td key={k} className="num">{f(r?.[key])}</td>)}</tr>
                ))}
              </tbody>
            </Table>
          </Panel>
          <Panel title="Calendar years">
            <Bars data={model.years} x="year" series={series} format={(v) => pct(v, 0)} />
            <Note>The first and last years can be partial.</Note>
          </Panel>
          {funds.length > 1 && (
            <Panel title="Correlation of daily returns">
              <Table caption="Correlation matrix">
                <thead>{head}</thead>
                <tbody>
                  {funds.map((f, i) => (
                    <tr key={f.code}><td>{label(f)}</td>{model.corr[i].map((c, j) => <td key={j} className="num" style={{ background: `rgb(var(--accent) / ${Math.max(0, c) * 0.25})` }}>{fixed(c)}</td>)}</tr>
                  ))}
                </tbody>
              </Table>
              <Note>Close to 1 means the funds move together and add little diversification to each other.</Note>
            </Panel>
          )}
        </>
      )}
    </>
  );
}

export function RollingReturns() {
  const { funds, ready, frame } = useSelection(3);
  const [months, setMonths] = useState(36);
  const [target, setTarget] = useState(12);
  const model = useMemo(() => {
    if (!ready) return null;
    const rolls = funds.map((f) => rollingReturns(f.series, months));
    const merged = new Map<number, Record<string, number>>();
    rolls.forEach((r, k) => r.forEach((p) => merged.set(p.d, { ...(merged.get(p.d) ?? { d: p.d }), [`f${k}`]: p.v })));
    return {
      rows: [...merged.values()].sort((a, b) => a.d - b.d),
      stats: rolls.map((r) => summarise(r.map((p) => p.v), target / 100)),
    };
  }, [funds, ready, months, target]);

  return (
    <>
      <PageHeader title="Rolling returns" intro="A single start date can flatter any fund. This looks at every holding period of the length you choose." />
      {frame}
      {ready && model && (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <Segmented label="Holding period" value={months} onChange={setMonths}
              options={[{ value: 12, label: '1 year' }, { value: 36, label: '3 years' }, { value: 60, label: '5 years' }, { value: 120, label: '10 years' }]} />
            <div className="w-44"><NumberField label="Your target" suffix="% a year" value={target} onChange={setTarget} min={-20} max={50} /></div>
          </div>
          {!model.rows.length ? <Empty title="Not enough history">None of these funds is old enough for this holding period.</Empty> : (
            <>
              <Panel title="Return of each window, by end date">
                <Lines data={downsample(model.rows, 500)} reference={target / 100} format={(v) => pct(v, 1)} series={funds.map((f, i) => ({ key: `f${i}`, name: label(f) }))} />
              </Panel>
              <Panel title="How the windows turned out">
                <Table caption="Rolling return statistics">
                  <thead><tr><th scope="col">Fund</th><th>Windows</th><th>Lowest</th><th>Median</th><th>Average</th><th>Highest</th><th>Loss windows</th><th>Met target</th></tr></thead>
                  <tbody>
                    {funds.map((f, i) => {
                      const s = model.stats[i];
                      return (
                        <tr key={f.code}>
                          <td>{label(f)}</td><td className="num">{s.count}</td><td className="num">{pct(s.min)}</td><td className="num">{pct(s.median)}</td>
                          <td className="num">{pct(s.mean)}</td><td className="num">{pct(s.max)}</td><td className="num">{pct(s.negativeShare, 1)}</td><td className="num">{pct(s.targetShare, 1)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </Table>
                <Note>Windows overlap, so they are not independent observations. {months > 12 ? 'Returns are annualised.' : 'Returns are for the one year.'}</Note>
              </Panel>
            </>
          )}
        </>
      )}
    </>
  );
}

export function PointToPoint() {
  const { funds, ready, frame } = useSelection(4);
  const [from, setFrom] = useState(dayToIso(addMonths(today(), -36)));
  const [to, setTo] = useState(dayToIso(today()));
  const a = isoToDay(from), b = isoToDay(to);
  const rows = funds.map((f) => {
    const start = onOrBefore(f.series, a), end = onOrBefore(f.series, b);
    if (!start || !end || end.d <= start.d) return { f, start: undefined, end: undefined, abs: NaN, ann: NaN };
    const days = end.d - start.d;
    return { f, start, end, abs: absoluteReturn(start.v, end.v), ann: days >= 365 ? cagr(start.v, end.v, days) : NaN };
  });
  return (
    <>
      <PageHeader title="Point to point returns" intro="The exact return between two dates. A holiday uses the last NAV published before it." />
      {frame}
      {ready && (
        <>
          <div className="panel grid gap-3 sm:grid-cols-2">
            <DateField label="From" value={from} onChange={setFrom} />
            <DateField label="To" value={to} onChange={setTo} />
          </div>
          {a >= b ? <ErrorBox message="The start date must be before the end date." /> : (
            <Panel title="Result">
              <Table caption="Point to point returns">
                <thead><tr><th scope="col">Fund</th><th>Start NAV</th><th>End NAV</th><th>Total return</th><th>CAGR</th><th>₹1 lakh became</th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.f.code}>
                      <td>{label(r.f)}</td>
                      <td className="num">{r.start ? <>{r.start.v.toFixed(4)}<span className="block text-xs text-sub">{date(r.start.d)}</span></> : 'No data'}</td>
                      <td className="num">{r.end ? <>{r.end.v.toFixed(4)}<span className="block text-xs text-sub">{date(r.end.d)}</span></> : '–'}</td>
                      <td className={`num ${tone(r.abs)}`}>{signedPct(r.abs)}</td>
                      <td className={`num ${tone(r.ann)}`}>{signedPct(r.ann)}</td>
                      <td className="num">{Number.isFinite(r.abs) ? `₹${Math.round(100000 * (1 + r.abs)).toLocaleString('en-IN')}` : '–'}</td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <Note>CAGR is shown only for periods of a year or more.</Note>
            </Panel>
          )}
        </>
      )}
    </>
  );
}

const CRASHES = [
  { name: '2013 taper tantrum', from: '2013-05-15', to: '2013-08-31' },
  { name: '2015–16 global sell-off', from: '2015-03-01', to: '2016-02-29' },
  { name: '2016 demonetisation', from: '2016-09-01', to: '2016-12-31' },
  { name: '2018 IL&FS and mid cap fall', from: '2018-08-01', to: '2018-10-31' },
  { name: '2020 Covid crash', from: '2020-01-10', to: '2020-03-31' },
  { name: '2021–22 rate rise fall', from: '2021-10-01', to: '2022-06-30' },
  { name: '2024–25 correction', from: '2024-09-01', to: '2025-04-30' },
  { name: '2026 oil and West Asia shock', from: '2026-01-01', to: '2026-04-30' },
];

export function CrashRecovery() {
  const { funds, ready, frame } = useSelection(4);
  const [threshold, setThreshold] = useState(10);
  const [pick, setPick] = useState(0);
  const falls = useMemo(
    () => CRASHES.map((c) => ({ c, per: funds.map((f) => windowFall(f.series, isoToDay(c.from), isoToDay(c.to))) })),
    [funds],
  );
  const focus: Point[] | undefined = funds[Math.min(pick, funds.length - 1)]?.series;
  const episodes = useMemo(() => (focus ? drawdownEpisodes(focus, threshold / 100).reverse() : []), [focus, threshold]);
  return (
    <>
      <PageHeader title="Crash and recovery" intro="How far each fund fell in past market stress, and how long it took to get back to its earlier high." />
      {frame}
      {ready && (
        <>
          <Panel title="Fall in each episode">
            <Bars height={320} x="name" format={(v) => pct(v, 0)} series={funds.map((f, i) => ({ key: `f${i}`, name: label(f) }))}
              data={falls.map(({ c, per }) => Object.fromEntries([['name', c.name.split(' ')[0]], ...per.map((p, i) => [`f${i}`, p?.depth ?? null])]) as Record<string, number | string | null>)} />
            <Table caption="Fall and recovery by episode">
              <thead><tr><th scope="col">Episode</th>{funds.map((f) => <th key={f.code} className="!whitespace-normal">{label(f)}</th>)}</tr></thead>
              <tbody>
                {falls.map(({ c, per }) => (
                  <tr key={c.name}>
                    <td>{c.name}</td>
                    {per.map((p, i) => (
                      <td key={i} className="num">
                        {p ? <>{pct(p.depth, 1)}<span className="block text-xs text-sub">{p.depth === 0 ? 'no fall' : p.recovery ? `back in ${p.recovery.d - p.trough.d} days` : 'not yet recovered'}</span></> : <span className="text-sub">not launched</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </Table>
            <Note>Fall is the largest peak-to-low drop inside each episode's date window. Recovery counts calendar days from the low.</Note>
          </Panel>
          <Panel title="Every large fall in one fund" action={
            <div className="flex flex-wrap gap-3">
              <div className="w-56"><Select label="Fund" value={Math.min(pick, funds.length - 1)} onChange={setPick} options={funds.map((f, i) => ({ value: i, label: label(f) }))} /></div>
              <div className="w-36"><NumberField label="Falls of at least" suffix="%" value={threshold} onChange={setThreshold} min={1} max={80} /></div>
            </div>
          }>
            <Table caption="Drawdown episodes">
              <thead><tr><th scope="col">Peak</th><th>Low</th><th>Fall</th><th>Days falling</th><th>Recovered on</th><th>Days to recover</th></tr></thead>
              <tbody>
                {episodes.map((e) => (
                  <tr key={e.peak.d}>
                    <td className="num">{date(e.peak.d)}</td><td className="num">{date(e.trough.d)}</td><td className="num text-down">{pct(e.depth, 1)}</td>
                    <td className="num">{e.trough.d - e.peak.d}</td><td className="num">{e.recovery ? date(e.recovery.d) : 'Not yet'}</td>
                    <td className="num">{e.recovery ? e.recovery.d - e.trough.d : '–'}</td>
                  </tr>
                ))}
                {!episodes.length && <tr><td colSpan={6}>No fall of {threshold}% or more.</td></tr>}
              </tbody>
            </Table>
            <button className="btn mt-3" onClick={() => downloadCsv('drawdowns.csv', [['Peak', 'Low', 'Fall %', 'Recovered'], ...episodes.map((e) => [dayToIso(e.peak.d), dayToIso(e.trough.d), +(e.depth * 100).toFixed(2), e.recovery ? dayToIso(e.recovery.d) : ''])])}>Download CSV</button>
          </Panel>
          <Stats items={funds.map((f) => ({ label: label(f), value: pct(riskStats(f.series, 0)?.maxDrawdown, 1), hint: 'Worst fall on record', tone: 'text-down' }))} />
        </>
      )}
    </>
  );
}
