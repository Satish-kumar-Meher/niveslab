import { ReactNode, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Bars, Lines } from '../components/charts';
import { Note, NumberField, PageHeader, Panel, Segmented, Stats, Table } from '../components/ui';
import { emi, lifeCover, loanSchedule, npv, paybackPeriod, project, requiredLumpsum, requiredSip, retirementPlan, RetirementInput } from '../lib/finance/planning';
import { irr } from '../lib/finance/xirr';
import { downsample } from '../lib/finance/series';
import { fixed, inr, inrShort, pct, signedPct, tone } from '../lib/format';

const Inputs = ({ children }: { children: ReactNode }) => <div className="panel grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{children}</div>;

export function InvestmentCalculator() {
  const [mode, setMode] = useState<'sip' | 'lumpsum' | 'goal'>('sip');
  const [sip, setSip] = useState(15000);
  const [lump, setLump] = useState(500000);
  const [goal, setGoal] = useState(10000000);
  const [years, setYears] = useState(10);
  const [rate, setRate] = useState(11);
  const [stepUp, setStepUp] = useState(0);
  const [inflation, setInflation] = useState(6);
  const [saved, setSaved] = useState(0);
  const r = rate / 100, su = stepUp / 100;
  const target = goal * (1 + inflation / 100) ** years;
  const need = requiredSip(target, r, years, su, saved);
  const p = project({
    lumpsum: mode === 'lumpsum' ? lump : mode === 'goal' ? saved : 0,
    sip: mode === 'sip' ? sip : mode === 'goal' ? need : 0, annual: r, years, stepUp: su,
  });
  const real = p.value / (1 + inflation / 100) ** years;
  return (
    <>
      <PageHeader title="SIP, lumpsum and goal calculator" intro="Project an investment at an assumed return, or work backwards from the amount a goal needs.">
        <Segmented label="Calculator type" value={mode} onChange={setMode} options={[{ value: 'sip', label: 'SIP' }, { value: 'lumpsum', label: 'Lumpsum' }, { value: 'goal', label: 'Goal' }]} />
      </PageHeader>
      <Inputs>
        {mode === 'sip' && <NumberField label="Monthly SIP" suffix="₹" value={sip} onChange={setSip} min={100} step={500} slider={[500, 200000]} />}
        {mode === 'lumpsum' && <NumberField label="One-time amount" suffix="₹" value={lump} onChange={setLump} min={100} step={10000} slider={[10000, 10000000]} />}
        {mode === 'goal' && <NumberField label="Goal in today's money" suffix="₹" value={goal} onChange={setGoal} min={1000} step={100000} slider={[100000, 50000000]} />}
        {mode === 'goal' && <NumberField label="Already saved for it" suffix="₹" value={saved} onChange={setSaved} step={10000} />}
        <NumberField label="Years" value={years} onChange={setYears} min={1} max={50} slider={[1, 40]} />
        <NumberField label="Expected return" suffix="% a year" value={rate} onChange={setRate} max={40} step={0.5} slider={[0, 25]} />
        {mode !== 'lumpsum' && <NumberField label="SIP step-up" suffix="% a year" value={stepUp} onChange={setStepUp} max={50} slider={[0, 25]} />}
        <NumberField label="Inflation" suffix="% a year" value={inflation} onChange={setInflation} max={20} step={0.5} slider={[0, 12]} />
      </Inputs>
      <Stats items={mode === 'goal' ? [
        { label: 'Goal cost then', value: inrShort(target), hint: inr(target) },
        { label: 'Monthly SIP needed', value: inr(need), hint: stepUp ? 'First year amount' : undefined },
        { label: 'Or invest once today', value: inr(Math.max(0, requiredLumpsum(target, r, years) - saved)), hint: 'Besides what is saved' },
      ] : [
        { label: 'Future value', value: inrShort(p.value), hint: inr(p.value) }, { label: 'You invest', value: inr(p.invested) },
        { label: 'Estimated gain', value: inr(p.value - p.invested) }, { label: "In today's money", value: inrShort(real), hint: `After ${inflation}% inflation` },
      ]} />
      <Panel title="Year by year">
        <Lines area x="year" time={false} format={inrShort} data={p.rows.map((x) => ({ year: `Y${+x.year.toFixed(1)}`, value: x.value, invested: x.invested }))} series={[{ key: 'value', name: 'Value' }, { key: 'invested', name: 'Invested' }]} />
        <Note>The yearly return is converted to a monthly rate that compounds back to it exactly, and SIPs are paid at the start of each month. Calculators that divide the yearly rate by 12 show a somewhat higher figure. Returns are not guaranteed.</Note>
      </Panel>
    </>
  );
}

export function Retirement() {
  const [i, setI] = useState<RetirementInput>({ age: 30, retireAge: 60, lifeAge: 85, expense: 60000, inflation: 0.06, preReturn: 0.11, postReturn: 0.08, savings: 500000, sip: 15000, stepUp: 0.05 });
  const set = (k: keyof RetirementInput, scale = 1) => (v: number) => setI({ ...i, [k]: v / scale });
  const valid = i.retireAge > i.age && i.lifeAge > i.retireAge;
  const r = retirementPlan(i);
  const later = retirementPlan({ ...i, retireAge: Math.min(i.retireAge + 3, i.lifeAge - 1) });
  const leaner = retirementPlan({ ...i, expense: i.expense * 0.9 });
  const pc = (v: number) => +(v * 100).toFixed(2);
  return (
    <>
      <PageHeader title="Retirement planner" intro="How large a corpus you need, whether your current plan gets there, and what changes the answer." />
      <Inputs>
        <NumberField label="Age now" value={i.age} onChange={set('age')} min={18} max={80} />
        <NumberField label="Retire at" value={i.retireAge} onChange={set('retireAge')} min={30} max={85} />
        <NumberField label="Plan until age" value={i.lifeAge} onChange={set('lifeAge')} min={50} max={110} />
        <NumberField label="Monthly expense today" suffix="₹" value={i.expense} onChange={set('expense')} step={1000} />
        <NumberField label="Current retirement savings" suffix="₹" value={i.savings} onChange={set('savings')} step={50000} />
        <NumberField label="Current monthly SIP" suffix="₹" value={i.sip} onChange={set('sip')} step={500} />
        <NumberField label="SIP step-up" suffix="% a year" value={pc(i.stepUp)} onChange={set('stepUp', 100)} max={30} />
        <NumberField label="Inflation" suffix="%" value={pc(i.inflation)} onChange={set('inflation', 100)} max={15} step={0.5} />
        <NumberField label="Return before retiring" suffix="%" value={pc(i.preReturn)} onChange={set('preReturn', 100)} max={25} step={0.5} />
        <NumberField label="Return after retiring" suffix="%" value={pc(i.postReturn)} onChange={set('postReturn', 100)} max={20} step={0.5} />
      </Inputs>
      {!valid ? <p role="alert" className="panel text-down">Retirement age must be above your age now, and the planning age above retirement.</p> : (
        <>
          <Stats items={[
            { label: 'Corpus needed', value: inrShort(r.needed), hint: `at age ${i.retireAge}` },
            { label: 'On track to have', value: inrShort(r.projected), tone: r.gap > 0 ? 'text-down' : 'text-up' },
            { label: 'Shortfall', value: inrShort(r.gap) },
            { label: 'Extra monthly SIP', value: inr(r.extraSip), hint: 'Closes the shortfall' },
            { label: 'First month expense then', value: inr(r.firstExpense) },
            { label: 'Money lasts', value: r.ranOutAge ? `to age ${r.ranOutAge.toFixed(1)}` : `past ${i.lifeAge}` },
          ]} />
          <Panel title="Corpus over your life, on the current plan">
            <Lines area x="age" time={false} format={inrShort} data={r.rows.map((x) => ({ age: String(+x.age.toFixed(1)), corpus: x.corpus }))} series={[{ key: 'corpus', name: 'Corpus' }]} />
          </Panel>
          <Panel title="What if">
            <Table caption="What-if scenarios">
              <thead><tr><th scope="col">Scenario</th><th>Corpus needed</th><th>Projected</th><th>Extra SIP</th></tr></thead>
              <tbody>
                {([['Current plan', r], ['Retire 3 years later', later], ['Spend 10% less', leaner]] as const).map(([n, x]) => (
                  <tr key={n}><td>{n}</td><td className="num">{inrShort(x.needed)}</td><td className="num">{inrShort(x.projected)}</td><td className="num">{inr(x.extraSip)}</td></tr>
                ))}
              </tbody>
            </Table>
            <Note>Fixed returns every year. Real returns arrive unevenly, and poor early years in retirement can exhaust a corpus sooner than shown. Excludes tax and pensions.</Note>
          </Panel>
        </>
      )}
    </>
  );
}

export function Emi() {
  const [principal, setPrincipal] = useState(5000000);
  const [rate, setRate] = useState(8.5);
  const [years, setYears] = useState(20);
  const [extra, setExtra] = useState(5000);
  const [lump, setLump] = useState(0);
  const [lumpMonth, setLumpMonth] = useState(12);
  const base = { principal, annual: rate / 100, months: Math.round(years * 12) };
  const plain = loanSchedule({ ...base, extraMonthly: 0, lumpsum: 0, lumpsumMonth: 0 });
  const pre = loanSchedule({ ...base, extraMonthly: extra, lumpsum: lump, lumpsumMonth: lumpMonth });
  const data = plain.rows.map((r, i) => ({ month: r.month, plain: r.balance, pre: pre.rows[i]?.balance ?? 0 }));
  return (
    <>
      <PageHeader title="Loan EMI and prepayment" intro="Your monthly instalment, the interest you will pay, and how much paying ahead saves." />
      <Inputs>
        <NumberField label="Loan amount" suffix="₹" value={principal} onChange={setPrincipal} min={1000} step={100000} slider={[100000, 30000000]} />
        <NumberField label="Interest rate" suffix="% a year" value={rate} onChange={setRate} max={40} step={0.05} slider={[5, 20]} />
        <NumberField label="Tenure" suffix="years" value={years} onChange={setYears} min={1} max={40} slider={[1, 30]} />
        <NumberField label="Extra every month" suffix="₹" value={extra} onChange={setExtra} step={500} />
        <NumberField label="One-time prepayment" suffix="₹" value={lump} onChange={setLump} step={10000} />
        <NumberField label="Paid after month" value={lumpMonth} onChange={setLumpMonth} min={1} max={480} />
      </Inputs>
      <Stats items={[
        { label: 'EMI', value: inr(emi(principal, base.annual, base.months)) },
        { label: 'Interest without prepaying', value: inrShort(plain.interest) },
        { label: 'Interest with prepaying', value: inrShort(pre.interest) },
        { label: 'Interest saved', value: inrShort(plain.interest - pre.interest), tone: 'text-up' },
        { label: 'Loan ends sooner by', value: `${Math.floor((plain.months - pre.months) / 12)}y ${(plain.months - pre.months) % 12}m` },
      ]} />
      <Panel title="Outstanding balance by month">
        <Lines x="month" time={false} format={inrShort} data={downsample(data)} series={[{ key: 'plain', name: 'Without prepaying' }, { key: 'pre', name: 'With prepaying' }]} />
        <Note>Monthly reducing balance. Prepayments shorten the tenure and the EMI stays the same. Check your lender for prepayment charges.</Note>
      </Panel>
    </>
  );
}

export function LifeCover() {
  const [v, setV] = useState({ annualExpense: 600000, years: 25, inflation: 6, returnRate: 7, loans: 3000000, goals: 2000000, assets: 1000000, existingCover: 0, income: 1500000 });
  const set = (k: keyof typeof v) => (x: number) => setV({ ...v, [k]: x });
  const r = lifeCover({ ...v, inflation: v.inflation / 100, returnRate: v.returnRate / 100 });
  return (
    <>
      <PageHeader title="Life cover calculator" intro="Estimate term insurance from what your family would actually need to replace." />
      <Inputs>
        <NumberField label="Family expenses a year" suffix="₹" value={v.annualExpense} onChange={set('annualExpense')} step={25000} />
        <NumberField label="Years of support needed" value={v.years} onChange={set('years')} min={1} max={60} />
        <NumberField label="Outstanding loans" suffix="₹" value={v.loans} onChange={set('loans')} step={100000} />
        <NumberField label="Future goals, today's value" suffix="₹" value={v.goals} onChange={set('goals')} step={100000} />
        <NumberField label="Savings your family can use" suffix="₹" value={v.assets} onChange={set('assets')} step={100000} />
        <NumberField label="Existing life cover" suffix="₹" value={v.existingCover} onChange={set('existingCover')} step={500000} />
        <NumberField label="Inflation" suffix="%" value={v.inflation} onChange={set('inflation')} max={15} step={0.5} />
        <NumberField label="Return on the payout" suffix="%" value={v.returnRate} onChange={set('returnRate')} max={20} step={0.5} />
        <NumberField label="Your yearly income" suffix="₹" value={v.income} onChange={set('income')} step={100000} />
      </Inputs>
      <Stats items={[
        { label: 'Additional cover needed', value: inrShort(r.cover), hint: inr(r.cover) },
        { label: 'Value of future expenses', value: inrShort(r.expensePv) },
        { label: 'Total family need', value: inrShort(r.gross) },
        { label: '10 to 15 times income', value: `${inrShort(v.income * 10)} – ${inrShort(v.income * 15)}`, hint: 'A rough cross-check' },
      ]} />
      <Panel title="What makes up the need">
        <Bars x="name" format={inrShort} series={[{ key: 'v', name: 'Amount' }]} data={[{ name: 'Expenses', v: r.expensePv }, { name: 'Loans', v: v.loans }, { name: 'Goals', v: v.goals }, { name: 'Savings', v: v.assets }, { name: 'Cover held', v: v.existingCover }]} />
        <Note>Cover needed is expenses, loans and goals, less savings and existing cover. This is an estimate and not insurance advice.</Note>
      </Panel>
    </>
  );
}

export function Roi() {
  const [cost, setCost] = useState(1000000);
  const [value, setValue] = useState(2000000);
  const [income, setIncome] = useState(0);
  const [years, setYears] = useState(6);
  const [inflation, setInflation] = useState(6);
  const total = value + income;
  const roi = total / cost - 1;
  const annual = (total / cost) ** (1 / years) - 1;
  const real = (1 + annual) / (1 + inflation / 100) - 1;
  return (
    <>
      <PageHeader title="ROI and CAGR calculator" intro="Turn a gain on property, gold, a deposit or anything else into a yearly rate you can compare." />
      <Inputs>
        <NumberField label="Amount invested" suffix="₹" value={cost} onChange={setCost} min={1} step={10000} />
        <NumberField label="Value now or at sale" suffix="₹" value={value} onChange={setValue} step={10000} />
        <NumberField label="Rent, dividends or interest received" suffix="₹" value={income} onChange={setIncome} step={10000} />
        <NumberField label="Years held" value={years} onChange={setYears} min={0.1} max={100} step={0.5} />
        <NumberField label="Inflation" suffix="%" value={inflation} onChange={setInflation} max={20} step={0.5} />
      </Inputs>
      <Stats items={[
        { label: 'Total return', value: signedPct(roi), tone: tone(roi) }, { label: 'CAGR', value: pct(annual), tone: tone(annual) },
        { label: 'After inflation', value: pct(real), tone: tone(real) }, { label: 'Gain', value: inr(total - cost), tone: tone(total - cost) },
      ]} />
      <Note>Income is added at the end without reinvestment. If it arrived over the years, use the NPV and IRR tool with each year's cash flow.</Note>
    </>
  );
}

export function Npv() {
  const [rate, setRate] = useState(10);
  const [flows, setFlows] = useState([-1000000, 200000, 250000, 300000, 350000, 400000]);
  const value = npv(rate / 100, flows);
  const internal = irr(flows);
  const payback = paybackPeriod(flows);
  const signChanges = flows.filter((f) => f !== 0).reduce((n, f, i, a) => n + (i > 0 && Math.sign(f) !== Math.sign(a[i - 1]) ? 1 : 0), 0);
  return (
    <>
      <PageHeader title="NPV and IRR calculator" intro="Does a property, business or policy beat what your money could earn elsewhere? Money paid out is negative." />
      <Panel title="Cash flows">
        <div className="mb-3 max-w-xs"><NumberField label="Your alternative return" suffix="% a year" value={rate} onChange={setRate} max={100} step={0.5} /></div>
        <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-5">
          {flows.map((f, i) => (
            <NumberField key={i} label={i === 0 ? 'Today' : `End of year ${i}`} value={f} min={-1e11} step={10000} onChange={(v) => setFlows(flows.map((x, j) => (j === i ? v : x)))} />
          ))}
        </div>
        <div className="mt-3 flex gap-2">
          <button className="btn" onClick={() => setFlows([...flows, 0])} disabled={flows.length >= 41}><Plus className="h-4 w-4" aria-hidden /> Add year</button>
          <button className="btn" onClick={() => setFlows(flows.slice(0, -1))} disabled={flows.length <= 2}><Trash2 className="h-4 w-4" aria-hidden /> Remove last year</button>
        </div>
      </Panel>
      <Stats items={[
        { label: 'Net present value', value: inr(value), tone: tone(value), hint: value >= 0 ? 'Beats your alternative' : 'Falls short of your alternative' },
        { label: 'IRR', value: pct(internal), hint: signChanges > 1 ? 'Flows change sign more than once, so rely on NPV' : undefined },
        { label: 'Payback', value: payback === null ? 'Never' : `${fixed(payback, 1)} years`, hint: 'Undiscounted' },
      ]} />
      <Panel title="Cash flow by year">
        <Bars signed x="year" format={inrShort} series={[{ key: 'v', name: 'Cash flow' }]} data={flows.map((v, i) => ({ year: String(i), v }))} />
      </Panel>
    </>
  );
}
