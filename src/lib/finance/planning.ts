/** Monthly rate that compounds to exactly the stated annual rate. */
export const monthlyRate = (annual: number) => Math.pow(1 + annual, 1 / 12) - 1;

/** Year-by-year growth of a lumpsum plus a start-of-month SIP with yearly step-up. */
export function project(opts: { lumpsum: number; sip: number; annual: number; years: number; stepUp: number }) {
  const r = monthlyRate(opts.annual);
  let value = opts.lumpsum, invested = opts.lumpsum;
  const rows = [{ year: 0, invested, value }];
  for (let m = 0; m < Math.round(opts.years * 12); m++) {
    const pay = opts.sip * Math.pow(1 + opts.stepUp, Math.floor(m / 12));
    value = (value + pay) * (1 + r);
    invested += pay;
    if ((m + 1) % 12 === 0 || m + 1 === Math.round(opts.years * 12)) rows.push({ year: (m + 1) / 12, invested, value });
  }
  return { value, invested, rows };
}

/** SIP needed to reach `target`, after existing savings have grown. */
export function requiredSip(target: number, annual: number, years: number, stepUp: number, existing = 0) {
  const grown = project({ lumpsum: existing, sip: 0, annual, years, stepUp: 0 }).value;
  const gap = Math.max(0, target - grown);
  const perRupee = project({ lumpsum: 0, sip: 1, annual, years, stepUp }).value;
  return perRupee > 0 ? gap / perRupee : NaN;
}
export const requiredLumpsum = (target: number, annual: number, years: number) => target / Math.pow(1 + annual, years);

export type RetirementInput = {
  age: number; retireAge: number; lifeAge: number; expense: number; inflation: number;
  preReturn: number; postReturn: number; savings: number; sip: number; stepUp: number;
};
export function retirementPlan(i: RetirementInput) {
  const yearsTo = Math.max(0, i.retireAge - i.age);
  const months = Math.max(0, Math.round((i.lifeAge - i.retireAge) * 12));
  const firstExpense = i.expense * Math.pow(1 + i.inflation, yearsTo);
  const r = monthlyRate(i.postReturn), g = monthlyRate(i.inflation);
  // Present value, at retirement, of an inflating expense paid at the start of each month.
  let needed = 0;
  for (let m = 0; m < months; m++) needed += (firstExpense * Math.pow(1 + g, m)) / Math.pow(1 + r, m);
  const projected = project({ lumpsum: i.savings, sip: i.sip, annual: i.preReturn, years: yearsTo, stepUp: i.stepUp });
  const gap = Math.max(0, needed - projected.value);
  const extraSip = yearsTo > 0 ? requiredSip(gap, i.preReturn, yearsTo, i.stepUp) : NaN;

  const rows = projected.rows.map((x) => ({ age: i.age + x.year, corpus: x.value }));
  let corpus = projected.value, ranOutAge: number | null = null;
  for (let m = 0; m < months; m++) {
    const spend = firstExpense * Math.pow(1 + g, m);
    if (corpus + 0.5 < spend && ranOutAge === null) ranOutAge = i.retireAge + m / 12;
    corpus = Math.max(0, corpus - spend) * (1 + r);
    if ((m + 1) % 12 === 0) rows.push({ age: i.retireAge + (m + 1) / 12, corpus });
  }
  return { needed, projected: projected.value, gap, extraSip, firstExpense, ranOutAge, rows };
}

export const emi = (principal: number, annual: number, months: number) => {
  const r = annual / 12; // lenders quote a nominal annual rate compounded monthly
  return r === 0 ? principal / months : (principal * r * (1 + r) ** months) / ((1 + r) ** months - 1);
};

export function loanSchedule(p: {
  principal: number; annual: number; months: number; extraMonthly: number; lumpsum: number; lumpsumMonth: number;
}) {
  const instalment = emi(p.principal, p.annual, p.months);
  let balance = p.principal, interest = 0, m = 0;
  const rows: { month: number; balance: number; interest: number }[] = [{ month: 0, balance, interest }];
  while (balance > 0.01 && m < p.months) {
    m++;
    const i = balance * (p.annual / 12);
    interest += i;
    let paid = Math.min(balance + i, instalment + p.extraMonthly);
    balance = balance + i - paid;
    if (m === p.lumpsumMonth && p.lumpsum > 0) { paid = Math.min(balance, p.lumpsum); balance -= paid; }
    rows.push({ month: m, balance: Math.max(0, balance), interest });
  }
  return { emi: instalment, months: m, interest, total: p.principal + interest, rows };
}

/** Needs-based term cover: income replacement + debts + goals - assets - existing cover. */
export function lifeCover(p: {
  annualExpense: number; years: number; inflation: number; returnRate: number;
  loans: number; goals: number; assets: number; existingCover: number;
}) {
  let expensePv = 0;
  for (let y = 0; y < p.years; y++)
    expensePv += (p.annualExpense * (1 + p.inflation) ** y) / (1 + p.returnRate) ** y;
  const gross = expensePv + p.loans + p.goals;
  return { expensePv, gross, cover: Math.max(0, gross - p.assets - p.existingCover) };
}

/** flows[0] happens today; flows[t] at the end of year t. */
export const npv = (rate: number, flows: number[]) => flows.reduce((a, f, t) => a + f / (1 + rate) ** t, 0);
export function paybackPeriod(flows: number[]): number | null {
  let cum = 0;
  for (let t = 0; t < flows.length; t++) {
    const prev = cum;
    cum += flows[t];
    if (t > 0 && prev < 0 && cum >= 0) return t - 1 + -prev / flows[t];
  }
  return null;
}
