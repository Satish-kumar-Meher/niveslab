import {
  Activity, ArrowLeftRight, Banknote, Briefcase, Calculator, Combine, Filter, GitCompare, 
  Landmark, LineChart, PiggyBank, Repeat, Scale, Search, ShieldCheck, Table2, TrendingDown, LucideIcon,
} from 'lucide-react';

export type Tool = { path: string; name: string; blurb: string; icon: LucideIcon };
export const TOOL_GROUPS: { title: string; tools: Tool[] }[] = [
  { title: 'Research', tools: [
    { path: '/funds', name: 'Fund analyser', icon: Search, blurb: 'Returns, risk, drawdowns and benchmark statistics for one fund.' },
    { path: '/compare', name: 'Compare funds', icon: GitCompare, blurb: 'Up to four funds on the same dates, with correlation.' },
    { path: '/screener', name: 'Fund screener', icon: Filter, blurb: 'Rank a category by return, risk and consistency.' },
    { path: '/rolling-returns', name: 'Rolling returns', icon: Activity, blurb: 'Every 1 to 10 year window, and how often it met your target.' },
    { path: '/point-to-point', name: 'Point to point returns', icon: ArrowLeftRight, blurb: 'Exact return between any two dates.' },
    { path: '/crash-recovery', name: 'Crash and recovery', icon: TrendingDown, blurb: 'How far funds fell in market stress and how long recovery took.' },
  ] },
  { title: 'Holdings', tools: [
    { path: '/holdings', name: 'Holdings explorer', icon: Table2, blurb: 'Import a fund house portfolio file and read sectors and concentration.' },
    { path: '/overlap', name: 'Portfolio overlap', icon: Combine, blurb: 'How much two funds hold in common.' },
  ] },
  { title: 'Backtests', tools: [
    { path: '/sip-backtest', name: 'SIP backtest', icon: Repeat, blurb: 'What a real monthly SIP would be worth, with XIRR.' },
    { path: '/swp-backtest', name: 'SWP backtest', icon: Banknote, blurb: 'Test monthly withdrawals from a basket of funds.' },
    { path: '/portfolio', name: 'My portfolio', icon: Briefcase, blurb: 'Record purchases and see current value and XIRR.' },
  ] },
  { title: 'Planners', tools: [
    { path: '/calculator', name: 'SIP, lumpsum and goal', icon: Calculator, blurb: 'Project growth or find the investment a goal needs.' },
    { path: '/retirement', name: 'Retirement planner', icon: PiggyBank, blurb: 'Corpus needed, whether it lasts, and the SIP that closes the gap.' },
    { path: '/emi', name: 'Loan EMI and prepayment', icon: Landmark, blurb: 'EMI, total interest and what prepaying saves.' },
    { path: '/life-cover', name: 'Life cover', icon: ShieldCheck, blurb: 'Estimate the term insurance your family needs.' },
    { path: '/roi', name: 'ROI and CAGR', icon: LineChart, blurb: 'Yearly return on property, gold, FD or anything else.' },
    { path: '/npv', name: 'NPV and IRR', icon: Scale, blurb: 'Check whether a deal beats your alternative return.' },
  ] },
];
