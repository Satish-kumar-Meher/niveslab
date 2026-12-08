import { describe, expect, it } from 'vitest';
import { addMonths, dayToIso, idxOnOrBefore, isoToDay, Point } from '../src/lib/finance/series';
import { cagr, calendarReturns, monthlyReturns, rollingReturns, trailingReturns } from '../src/lib/finance/returns';
import { irr, xirr } from '../src/lib/finance/xirr';
import { correlation, drawdownEpisodes, maxDrawdown, riskStats, stdev, versusBenchmark, windowFall } from '../src/lib/finance/risk';
import { sipBacktest, STAMP_FROM, swpBacktest } from '../src/lib/finance/backtest';
import { emi, lifeCover, loanSchedule, monthlyRate, npv, paybackPeriod, project, requiredSip, retirementPlan } from '../src/lib/finance/planning';
import { concentration, portfolioOverlap } from '../src/lib/finance/overlap';
import { parseNavData, matchesPlan } from '../src/lib/data/mfapi';
import { inCategory, parseNavAll } from '../src/lib/data/amfi';
import { parseCsv, parsePortfolioSheet } from '../src/lib/data/holdings';

const day = isoToDay;
/** Daily series growing at a constant annual rate. */
const growing = (from: string, days: number, annual: number): Point[] =>
  Array.from({ length: days }, (_, i) => ({ d: day(from) + i, v: 100 * (1 + annual) ** (i / 365) }));

describe('dates', () => {
  it('clamps month ends', () => {
    expect(dayToIso(addMonths(day('2024-03-31'), -1))).toBe('2024-02-29');
    expect(dayToIso(addMonths(day('2023-01-31'), 1))).toBe('2023-02-28');
  });
  it('finds the last point on or before a date', () => {
    const s = [{ d: 1, v: 1 }, { d: 5, v: 1 }];
    expect([idxOnOrBefore(s, 0), idxOnOrBefore(s, 4), idxOnOrBefore(s, 5)]).toEqual([-1, 0, 1]);
  });
  it('has the right stamp duty start date', () => expect(dayToIso(STAMP_FROM)).toBe('2020-07-01'));
});

describe('returns', () => {
  const s = growing('2015-01-01', 4000, 0.12);
  it('CAGR doubles over two years at 41.42%', () => expect(cagr(100, 200, 730)).toBeCloseTo(0.41421356, 6));
  it('trailing and rolling recover a constant growth rate', () => {
    const t = Object.fromEntries(trailingReturns(s).map((x) => [x.label, x.value]));
    expect(t['5Y']).toBeCloseTo(0.12, 6);
    for (const r of rollingReturns(s, 36)) expect(r.v).toBeCloseTo(0.12, 6);
  });
  it('returns null when history is too short', () =>
    expect(trailingReturns(growing('2024-01-01', 100, 0.1)).find((x) => x.label === '1Y')!.value).toBeNull());
  it('chains monthly and calendar returns', () => {
    const p = [{ d: day('2022-12-30'), v: 100 }, { d: day('2023-01-31'), v: 110 }, { d: day('2023-12-29'), v: 121 }, { d: day('2024-01-31'), v: 133.1 }];
    expect(monthlyReturns(p).map((x) => +x.v.toFixed(4))).toEqual([0.1, 0.1, 0.1]);
    expect(calendarReturns(p).map((x) => +x.v.toFixed(4))).toEqual([0, 0.21, 0.1]);
  });
});

describe('xirr and irr', () => {
  it('matches a one-year 10% gain', () =>
    expect(xirr([{ d: 0, amount: -1000 }, { d: 365, amount: 1100 }])).toBeCloseTo(0.1, 8));
  it("matches Excel's XIRR documentation example", () => {
    const f = ([['2008-01-01', -10000], ['2008-03-01', 2750], ['2008-10-30', 4250], ['2009-02-15', 3250], ['2009-04-01', 2750]] as const)
      .map(([d, amount]) => ({ d: day(d), amount }));
    expect(xirr(f)).toBeCloseTo(0.373362535, 6);
  });
  it('handles losses and rejects one-sided flows', () => {
    expect(xirr([{ d: 0, amount: -100 }, { d: 365, amount: 50 }])).toBeCloseTo(-0.5, 8);
    expect(xirr([{ d: 0, amount: -100 }])).toBeNaN();
  });
  it('irr', () => expect(irr([-100, 60, 60])).toBeCloseTo(0.1306623863, 8));
});

describe('risk', () => {
  const p = [100, 120, 90, 100, 130, 117].map((v, i) => ({ d: i, v }));
  it('sample standard deviation', () => expect(stdev([2, 4, 4, 4, 5, 5, 7, 9])).toBeCloseTo(2.138089935, 8));
  it('max drawdown and recovery', () => {
    const m = maxDrawdown(p)!;
    expect(m.depth).toBeCloseTo(-0.25, 10);
    expect([m.peak.d, m.trough.d, m.recovery!.d]).toEqual([1, 2, 4]);
    expect(drawdownEpisodes(p, 0.1).map((e) => e.recovery?.d ?? null)).toEqual([4, null]);
  });
  it('window fall', () => expect(windowFall(p, 1, 3)!.depth).toBeCloseTo(-0.25, 10));
  it('smooth growth has near-zero volatility', () => expect(riskStats(growing('2020-01-01', 800, 0.1), 0.06)!.volatility).toBeLessThan(1e-9));
  it('a fund against itself has beta 1, alpha 0', () => {
    const s = Array.from({ length: 300 }, (_, i) => ({ d: day('2020-01-01') + i, v: 100 + 10 * Math.sin(i / 5) + i / 10 }));
    const v = versusBenchmark(s, s, 0.06)!;
    expect(v.beta).toBeCloseTo(1, 8);
    expect(v.alpha).toBeCloseTo(0, 8);
    expect(v.upCapture).toBeCloseTo(1, 8);
    expect(correlation([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1, 10);
  });
});

describe('backtests', () => {
  const flat = Array.from({ length: 800 }, (_, i) => ({ d: day('2018-01-01') + i, v: 10 }));
  it('SIP on a flat NAV returns exactly what went in', () => {
    const r = sipBacktest(flat, { amount: 1000, start: day('2018-01-01'), end: day('2018-12-31'), stepUp: 0 })!;
    expect([r.instalments, r.invested, r.value]).toEqual([12, 12000, 12000]);
    expect(r.xirr).toBeCloseTo(0, 6);
  });
  it('SIP step-up raises the second year', () => {
    const r = sipBacktest(flat, { amount: 1000, start: day('2018-01-01'), end: day('2019-12-31'), stepUp: 0.1 })!;
    expect(r.invested).toBeCloseTo(12000 + 13200, 8);
  });
  it('SIP XIRR equals the fund growth rate', () => {
    const r = sipBacktest(growing('2017-01-01', 1000, 0.15), { amount: 5000, start: day('2017-01-01'), end: day('2019-06-01'), stepUp: 0 })!;
    expect(r.xirr).toBeCloseTo(0.15, 6);
  });
  it('SWP depletes a flat corpus on schedule', () => {
    const r = swpBacktest([{ series: flat, weight: 100 }], { corpus: 10000, monthly: 1000, start: day('2018-01-01'), end: day('2019-12-31'), stepUp: 0, rebalance: false })!;
    expect(r.count).toBe(10);
    expect(r.withdrawn).toBeCloseTo(10000, 6);
    expect(dayToIso(r.depletedOn!)).toBe('2018-11-01');
  });
});

describe('planning', () => {
  it('monthly rate compounds back to the annual rate', () => expect((1 + monthlyRate(0.12)) ** 12).toBeCloseTo(1.12, 12));
  it('SIP future value matches the annuity-due formula', () => {
    const r = monthlyRate(0.12);
    const formula = 10000 * (((1 + r) ** 180 - 1) / r) * (1 + r);
    expect(project({ lumpsum: 0, sip: 10000, annual: 0.12, years: 15, stepUp: 0 }).value).toBeCloseTo(formula, 3);
  });
  it('required SIP reaches the target', () => {
    const sip = requiredSip(1e7, 0.11, 10, 0.05, 100000);
    expect(project({ lumpsum: 100000, sip, annual: 0.11, years: 10, stepUp: 0.05 }).value).toBeCloseTo(1e7, 2);
  });
  it('EMI matches the standard value', () => expect(emi(1000000, 0.1, 120)).toBeCloseTo(13215.07, 2));
  it('prepayment saves interest and the schedule closes', () => {
    const base = { principal: 1000000, annual: 0.1, months: 120, lumpsum: 0, lumpsumMonth: 0 };
    const a = loanSchedule({ ...base, extraMonthly: 0 }), b = loanSchedule({ ...base, extraMonthly: 5000 });
    expect(a.months).toBe(120);
    expect(a.rows[120].balance).toBeCloseTo(0, 4);
    expect(b.interest).toBeLessThan(a.interest);
  });
  it('retirement corpus lasts exactly when fully funded', () => {
    const i = { age: 60, retireAge: 60, lifeAge: 80, expense: 50000, inflation: 0.06, preReturn: 0.1, postReturn: 0.08, savings: 0, sip: 0, stepUp: 0 };
    const need = retirementPlan(i).needed;
    expect(retirementPlan({ ...i, savings: need }).ranOutAge).toBeNull();
    expect(retirementPlan({ ...i, savings: need * 0.8 }).ranOutAge).not.toBeNull();
  });
  it('life cover, NPV and payback', () => {
    expect(lifeCover({ annualExpense: 100, years: 5, inflation: 0.05, returnRate: 0.05, loans: 50, goals: 0, assets: 100, existingCover: 0 }).cover).toBeCloseTo(450, 8);
    expect(npv(0.1, [-100, 110])).toBeCloseTo(0, 10);
    expect(paybackPeriod([-100, 50, 100])).toBeCloseTo(1.5, 10);
  });
});

describe('holdings', () => {
  const a = [{ isin: 'X', name: 'X', sector: 'IT', weight: 10 }, { isin: 'Y', name: 'Y', sector: 'IT', weight: 5 }];
  const b = [{ isin: 'X', name: 'X Ltd', sector: 'IT', weight: 4 }, { isin: 'Z', name: 'Z', sector: 'Auto', weight: 6 }];
  it('overlap is the sum of minimum weights', () => expect(portfolioOverlap(a, b).overlap).toBe(4));
  it('equal weights give the true effective count', () => expect(concentration([a[1], { ...b[1], weight: 5 }]).effectiveStocks).toBeCloseTo(2, 10));
  it('reads an AMC-style sheet with fraction percentages', () => {
    const h = parsePortfolioSheet([
      ['Sample Flexi Cap Fund'], [], ['Name of the Instrument', 'ISIN', 'Industry', 'Quantity', 'Market value (Rs. in Lakhs)', '% to NAV'],
      ['Equity'], ['Alpha Ltd', 'INE000A01010', 'Banks', 100, 500, 0.08], ['Beta Ltd', 'INE000B01018', 'IT', 50, 250, 0.04], ['Sub Total', '', '', '', 750, 0.12],
    ]);
    expect(h.map((x) => [x.name, +x.weight.toFixed(2)])).toEqual([['Alpha Ltd', 8], ['Beta Ltd', 4]]);
  });
  it('keeps companies with Total in the name and drops summary rows', () => {
    const h = parsePortfolioSheet([
      ['Name of Instrument', 'ISIN', '% to NAV'],
      ['Adani Total Gas Ltd', 'INE399L01023', 2], ['Total', '', 2], ['Grand Total', '', 100],
    ]);
    expect(h.map((x) => x.name)).toEqual(['Adani Total Gas Ltd']);
  });
  it('parses quoted CSV', () => expect(parseCsv('a,"b,c","d""e"\r\n1,2,3')).toEqual([['a', 'b,c', 'd"e'], ['1', '2', '3']]));
});

describe('data parsing', () => {
  it('sorts MFapi rows and drops bad values', () =>
    expect(parseNavData([{ date: '02-01-2024', nav: '11.5' }, { date: '01-01-2024', nav: '11' }, { date: '31-12-2023', nav: '0.00000' }]).map((p) => p.v)).toEqual([11, 11.5]));
  it('filters plans', () => {
    expect(matchesPlan('X Fund - Direct Plan - Growth', 'direct')).toBe(true);
    expect(matchesPlan('X Fund - Direct Plan - IDCW', 'direct')).toBe(false);
    expect(matchesPlan('X Fund - Regular Plan - Growth', 'regular')).toBe(true);
    expect(matchesPlan('X Dividend Yield Fund - Direct Plan - Growth', 'direct')).toBe(true);
    expect(matchesPlan('X Growth Fund - Direct Plan - IDCW Payout', 'direct')).toBe(false);
  });
  it('parses the AMFI file layout', () => {
    const list = parseNavAll('Scheme Code;ISIN Div Payout/ ISIN Growth;ISIN Div Reinvestment;Scheme Name;Net Asset Value;Date\n\nOpen Ended Schemes(Equity Scheme - Large Cap Fund)\n\nSample Mutual Fund\n\n1;INF1;-;Sample Large Cap - Direct - Growth;12.5;07-Dec-2026\n2;-;-;Closed;N.A.;07-Dec-2026');
    expect(list).toEqual([{ code: 1, name: 'Sample Large Cap - Direct - Growth', nav: 12.5, date: '07-Dec-2026', category: 'Equity Scheme - Large Cap Fund', amc: 'Sample Mutual Fund' }]);
    expect(inCategory(list[0].category, 'Large Cap Fund')).toBe(true);
    expect(inCategory('Equity Scheme - Large & Mid Cap Fund', 'Mid Cap Fund')).toBe(false);
  });
});
