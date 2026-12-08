import { StrictMode, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import Home from './pages/Home';
import './index.css';

const page = (load: () => Promise<Record<string, unknown>>, name = 'default') =>
  lazy(async () => ({ default: (await load())[name] as () => JSX.Element }));

const research = () => import('./pages/research');
const backtests = () => import('./pages/backtests');
const holdings = () => import('./pages/holdings');
const planners = () => import('./pages/planners');

const routes: [string, ReturnType<typeof page>][] = [
  ['funds', page(() => import('./pages/FundAnalyser'))],
  ['compare', page(research, 'Compare')],
  ['screener', page(() => import('./pages/Screener'))],
  ['rolling-returns', page(research, 'RollingReturns')],
  ['point-to-point', page(research, 'PointToPoint')],
  ['crash-recovery', page(research, 'CrashRecovery')],
  ['holdings', page(holdings, 'HoldingsExplorer')],
  ['overlap', page(holdings, 'Overlap')],
  ['sip-backtest', page(backtests, 'SipBacktest')],
  ['swp-backtest', page(backtests, 'SwpBacktest')],
  ['portfolio', page(backtests, 'MyPortfolio')],
  ['calculator', page(planners, 'InvestmentCalculator')],
  ['retirement', page(planners, 'Retirement')],
  ['emi', page(planners, 'Emi')],
  ['life-cover', page(planners, 'LifeCover')],
  ['roi', page(planners, 'Roi')],
  ['npv', page(planners, 'Npv')],
];

const client = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            {routes.map(([path, Page]) => <Route key={path} path={path} element={<Page />} />)}
            <Route path="*" element={<Home />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
