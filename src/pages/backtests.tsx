import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Lines, Bars } from '../components/charts';
import { FundSearch } from '../components/FundPicker';
import { DateField, Empty, ErrorBox, Loading, Note, NumberField, PageHeader, Panel, Stats, Table } from '../components/ui';
import { useSelection } from './research';
import { useFunds, useStored } from '../lib/hooks';
import { STAMP_DUTY, STAMP_FROM, sipBacktest, swpBacktest } from '../lib/finance/backtest';
import { addMonths, downsample, isoToDay, onOrAfter } from '../lib/finance/series';
import { Flow, xirr } from '../lib/finance/xirr';
import { shortName } from '../lib/data/mfapi';
import { date, dayToIso, downloadCsv, inr, inrShort, pct, signedPct, today, tone } from '../lib/format';

export function SipBacktest() {
  const { funds, ready, frame } = useSelection(3);
  const [amount, setAmount] = useState(10000);
  const [stepUp, setStepUp] = useState(0);
  const [from, setFrom] = useState(dayToIso(addMonths(today(), -60)));
  const [to, setTo] = useState(dayToIso(today()));
  const results = useMemo(() => {
    if (!ready) return [];
    // Start every fund on the same date so they receive identical instalments.
    const start = Math.max(isoToDay(from), ...funds.map((f) => f.series[0].d));
    const end = Math.min(isoToDay(to), ...funds.map((f) => f.series[f.series.length - 1].d));
    return funds.map((f) => ({ f, r: sipBacktest(f.series, { amount, start, end, stepUp: stepUp / 100 }) }));
  }, [funds, ready, amount, stepUp, from, to]);
  const ok = results.length > 0 && results.every((x) => x.r);
  const chart = useMemo(() => {
    if (!ok) return [];
    const m = new Map<number, Record<string, number>>();
    results.forEach(({ r }, k) => r!.rows.forEach((x) => m.set(x.d, { ...(m.get(x.d) ?? { d: x.d }), [`f${k}`]: x.value, invested: x.invested })));
    return downsample([...m.values()].sort((a, b) => a.d - b.d));
  }, [results, ok]);

  return (
    <>
      <PageHeader title="SIP backtest" intro="What a monthly SIP would be worth if you had run it, using the actual NAV on each instalment date." />
      {frame}
      {ready && (
        <>
          <div className="panel grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <NumberField label="Monthly SIP" suffix="₹" value={amount} onChange={setAmount} min={100} max={10000000} step={500} />
            <NumberField label="Yearly step-up" suffix="%" value={stepUp} onChange={setStepUp} max={100} />
            <DateField label="First instalment" value={from} onChange={setFrom} />
            <DateField label="Value on" value={to} onChange={setTo} />
          </div>
          {!ok ? <ErrorBox message="No instalments fall inside the NAV history. Check the dates." /> : (
            <>
              <Panel title="Value against money invested">
                <Lines data={chart} format={inrShort} series={[...results.map(({ f }, i) => ({ key: `f${i}`, name: shortName(f.meta.scheme_name) })), { key: 'invested', name: 'Invested', color: 'rgb(var(--sub))' }]} />
              </Panel>
              {results.map(({ f, r }) => (
                <Panel key={f.code} title={shortName(f.meta.scheme_name)} action={
                  <button className="btn" onClick={() => downloadCsv(`sip-${f.code}.csv`, [['Date', 'Invested', 'Value'], ...r!.rows.map((x) => [dayToIso(x.d), +x.invested.toFixed(2), +x.value.toFixed(2)])])}>Download CSV</button>
                }>
                  <Stats items={[
                    { label: 'Invested', value: inr(r!.invested), hint: `${r!.instalments} instalments` },
                    { label: 'Value', value: inr(r!.value), hint: `on ${date(r!.rows[r!.rows.length - 1].d)}` },
                    { label: 'Gain', value: inr(r!.gain), tone: tone(r!.gain) },
                    { label: r!.rows[r!.rows.length - 1].d - r!.rows[0].d >= 365 ? 'XIRR' : 'Total return', value: r!.rows[r!.rows.length - 1].d - r!.rows[0].d >= 365 ? pct(r!.xirr) : signedPct(r!.gain / r!.invested), hint: r!.rows[r!.rows.length - 1].d - r!.rows[0].d >= 365 ? 'Yearly, money weighted' : 'Under a year, so not annualised' },
                    { label: 'Deepest below cost', value: pct(r!.worst.gap, 1), hint: r!.worst.gap < 0 ? date(r!.worst.d) : 'Never below cost', tone: r!.worst.gap < 0 ? 'text-down' : '' },
                  ]} />
                </Panel>
              ))}
              <Note>Includes 0.005% stamp duty from July 2020. Excludes exit load and tax.</Note>
            </>
          )}
        </>
      )}
    </>
  );
}

export function SwpBacktest() {
  const { funds, ready, frame } = useSelection(5);
  const [weights, setWeights] = useState<Record<number, number>>({});
  const [corpus, setCorpus] = useState(5000000);
  const [monthly, setMonthly] = useState(30000);
  const [stepUp, setStepUp] = useState(5);
  const [from, setFrom] = useState(dayToIso(addMonths(today(), -120)));
  const [rebalance, setRebalance] = useState(true);
  const w = (code: number) => weights[code] ?? Math.round(100 / Math.max(1, funds.length));
  const r = useMemo(
    () => (ready ? swpBacktest(funds.map((f) => ({ series: f.series, weight: weights[f.code] ?? Math.round(100 / funds.length) })),
      { corpus, monthly, start: isoToDay(from), end: today(), stepUp: stepUp / 100, rebalance }) : null),
    [funds, ready, weights, corpus, monthly, stepUp, from, rebalance],
  );
  return (
    <>
      <PageHeader title="SWP backtest" intro="Invest a corpus in up to five funds, withdraw every month, and see whether it survived real markets." />
      {frame}
      {ready && (
        <>
          <div className="panel grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <NumberField label="Starting corpus" suffix="₹" value={corpus} onChange={setCorpus} min={10000} step={100000} />
            <NumberField label="Monthly withdrawal" suffix="₹" value={monthly} onChange={setMonthly} step={1000} />
            <NumberField label="Raise withdrawal yearly" suffix="%" value={stepUp} onChange={setStepUp} max={50} />
            <DateField label="Start date" value={from} onChange={setFrom} />
            {funds.map((f) => (
              <NumberField key={f.code} label={`Weight: ${shortName(f.meta.scheme_name)}`} value={w(f.code)} onChange={(v) => setWeights({ ...weights, [f.code]: v })} max={100} />
            ))}
            <label className="flex min-h-11 items-center gap-2 self-end text-sm">
              <input type="checkbox" className="h-5 w-5" checked={rebalance} onChange={(e) => setRebalance(e.target.checked)} /> Rebalance to these weights yearly
            </label>
          </div>
          {!r ? <ErrorBox message="These funds have no shared history after the start date, or all weights are zero." /> : (
            <>
              <Stats items={[
                { label: 'Value left', value: inr(r.finalValue), hint: `on ${date(r.end)}` },
                { label: 'Total withdrawn', value: inr(r.withdrawn), hint: `${r.count} withdrawals` },
                { label: 'Lowest value', value: inr(r.lowest) },
                { label: 'XIRR', value: r.end - r.start >= 365 ? pct(r.xirr) : '–', hint: 'Needs a year or more' },
                { label: 'Outcome', value: r.depletedOn ? 'Ran out' : 'Survived', hint: r.depletedOn ? date(r.depletedOn) : `Since ${date(r.start)}`, tone: r.depletedOn ? 'text-down' : 'text-up' },
              ]} />
              <Panel title="Corpus and withdrawals">
                <Lines data={downsample(r.rows)} format={inrShort} series={[{ key: 'value', name: 'Corpus value' }, { key: 'withdrawn', name: 'Withdrawn so far' }]} />
                <Note>Weights are scaled to 100%. Redemptions are taken in proportion to value. Excludes exit load and tax, including tax on rebalancing.</Note>
              </Panel>
            </>
          )}
        </>
      )}
    </>
  );
}

type Txn = { id: string; code: number; name: string; date: string; amount: number };

export function MyPortfolio() {
  const [txns, setTxns] = useStored<Txn[]>('portfolio', []);
  const [pick, setPick] = useState<{ code: number; name: string }>();
  const [amount, setAmount] = useState(10000);
  const [on, setOn] = useState(dayToIso(addMonths(today(), -12)));
  const codes = useMemo(() => [...new Set(txns.map((t) => t.code))], [txns]);
  const { funds, loading, error, retry } = useFunds(codes);

  const holdings = funds.map((f) => {
    const mine = txns.filter((t) => t.code === f.code);
    let units = 0, invested = 0, pending = 0;
    const flows: Flow[] = [];
    for (const t of mine) {
      const p = onOrAfter(f.series, isoToDay(t.date));
      if (!p) { pending++; continue; }
      units += (p.d >= STAMP_FROM ? t.amount * (1 - STAMP_DUTY) : t.amount) / p.v;
      invested += t.amount;
      flows.push({ d: p.d, amount: -t.amount });
    }
    const last = f.series[f.series.length - 1];
    const value = units * last.v;
    return { code: f.code, name: shortName(f.meta.scheme_name), units, invested, value, pending, flows, asOf: last.d };
  });
  const invested = holdings.reduce((a, h) => a + h.invested, 0);
  const value = holdings.reduce((a, h) => a + h.value, 0);
  const asOf = Math.max(0, ...holdings.map((h) => h.asOf));
  const allFlows = [...holdings.flatMap((h) => h.flows), { d: asOf, amount: value }];
  const complete = holdings.length === codes.length;

  return (
    <>
      <PageHeader title="My portfolio" intro="Add each purchase to see units, current value and XIRR. Entries are saved in this browser only." />
      <Panel title="Add a purchase">
        <FundSearch onPick={(h) => setPick({ code: h.schemeCode, name: h.schemeName })} />
        {pick && <p className="mt-2 text-sm">Selected: <strong>{pick.name}</strong></p>}
        <form className="mt-3 grid gap-3 sm:grid-cols-3" onSubmit={(e) => {
          e.preventDefault();
          if (pick && amount > 0) setTxns([...txns, { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, code: pick.code, name: pick.name, date: on, amount }]);
        }}>
          <DateField label="Purchase date" value={on} onChange={setOn} />
          <NumberField label="Amount" suffix="₹" value={amount} onChange={setAmount} min={1} />
          <button type="submit" className="btn-primary self-end" disabled={!pick}>Add purchase</button>
        </form>
        {!pick && <p className="mt-2 text-sm text-sub">Choose a fund first.</p>}
      </Panel>
      {!txns.length && <Empty title="No purchases yet">Add one above to start tracking.</Empty>}
      {loading && <Loading />}
      {error && <ErrorBox message={error.message} onRetry={retry} />}
      {complete && holdings.length > 0 && (
        <>
          <Stats items={[
            { label: 'Invested', value: inr(invested) }, { label: 'Current value', value: inr(value), hint: `Latest NAVs up to ${date(asOf)}` },
            { label: 'Gain', value: inr(value - invested), tone: tone(value - invested), hint: signedPct(invested ? value / invested - 1 : NaN) },
            { label: 'XIRR', value: pct(xirr(allFlows)), hint: 'Can be extreme for very recent purchases' },
          ]} />
          <Panel title="Allocation by value">
            <Bars horizontal x="name" height={Math.max(160, holdings.length * 48)} format={(v) => pct(v, 0)} series={[{ key: 'w', name: 'Share' }]}
              data={holdings.map((h) => ({ name: h.name.slice(0, 18), w: value ? h.value / value : 0 }))} />
          </Panel>
          <Panel title="By fund">
            <Table caption="Holdings by fund">
              <thead><tr><th scope="col">Fund</th><th>Units</th><th>Invested</th><th>Value</th><th>XIRR</th></tr></thead>
              <tbody>
                {holdings.map((h) => (
                  <tr key={h.code}>
                    <td className="!whitespace-normal">{h.name}{h.pending > 0 && <span className="block text-xs text-sub">{h.pending} purchase awaiting a NAV</span>}</td>
                    <td className="num">{h.units.toFixed(3)}</td><td className="num">{inr(h.invested)}</td><td className="num">{inr(h.value)}</td>
                    <td className="num">{pct(xirr([...h.flows, { d: h.asOf, amount: h.value }]))}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </Panel>
        </>
      )}
      {txns.length > 0 && (
        <Panel title="Purchases" action={<button className="btn" onClick={() => downloadCsv('purchases.csv', [['Date', 'Scheme code', 'Scheme', 'Amount'], ...txns.map((t) => [t.date, t.code, t.name, t.amount])])}>Download CSV</button>}>
          <Table caption="Purchases">
            <thead><tr><th scope="col">Date</th><th>Fund</th><th>Amount</th><th>Delete</th></tr></thead>
            <tbody>
              {txns.map((t) => (
                <tr key={t.id}>
                  <td className="num">{t.date}</td><td className="!whitespace-normal">{shortName(t.name)}</td><td className="num">{inr(t.amount)}</td>
                  <td><button className="btn !px-3" aria-label={`Delete ${inr(t.amount)} purchase of ${t.name} on ${t.date}`}
                    onClick={() => window.confirm(`Delete the ${inr(t.amount)} purchase on ${t.date}?`) && setTxns(txns.filter((x) => x.id !== t.id))}><Trash2 className="h-4 w-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Panel>
      )}
    </>
  );
}
