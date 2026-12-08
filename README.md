# NiveshLab

Mutual fund research and planning tools for Indian investors. TypeScript, React, Vite, Tailwind CSS, Recharts, TanStack Query.

## Run it
Needs Node 22.12 or newer.

    npm install
    npm run dev        # http://localhost:5173
    npm test           # calculation tests
    npm run build      # production build in dist/
    npm run preview    # serve the build

Docker with NGINX: `docker build -t niveshlab . && docker run -p 8080:80 niveshlab`

## Tools
Research: fund analyser, compare (up to 4), screener, rolling returns, point to point, crash and recovery.
Holdings: holdings explorer, portfolio overlap.
Backtests: SIP, SWP, my portfolio.
Planners: SIP/lumpsum/goal, retirement, EMI and prepayment, life cover, ROI/CAGR, NPV/IRR.

## Data
| Data | Source | How |
|---|---|---|
| Search and NAV history | api.mfapi.in | Called from the browser, cached for an hour |
| Category lists (screener) | AMFI NAVAll.txt | Proxied at `/amfi/NAVAll.txt`; falls back to name search |
| Holdings | Each fund house's monthly portfolio file | You import `.xlsx` or `.csv`; parsed in the browser |

MFapi has no holdings data. Two invented demo funds are shown until you import a file.

## Method
- CAGR and XIRR use Actual/365. XIRR is found by bracketing and bisection.
- Trailing returns use the last NAV on or before the start date; none is shown if that NAV is over 10 days older.
- Volatility is the sample standard deviation of NAV-to-NAV returns, annualised by the observed number of NAVs per year.
- Sharpe = (CAGR - risk-free) / volatility. Sortino uses downside deviation. Other sites may use mean returns, so ratios can differ.
- Alpha is Jensen's alpha against an index fund you choose. Capture ratios use monthly geometric means.
- SIP units are bought at the first NAV on or after each date, with 0.005% stamp duty from July 2020.
- Overlap is the sum of the smaller weight of each shared security.
- Planners convert the annual return to an equivalent monthly rate. EMI uses rate / 12.

## Limits
- Exit loads, capital gains tax and expense ratios (beyond what NAV already reflects) are not modelled. There is no AUM or expense ratio data.
- NAVs are not adjusted for IDCW payouts, so only growth plans are offered.
- Schemes without "Direct" in the name, ETFs included, are listed under Regular.
- Crash windows are fixed date ranges in `src/pages/research.tsx`.
- Old `.xls` files must be saved as `.xlsx` first. AMC layouts vary; check imported totals against the source file.
- The screener loads at most 150 schemes per run.
- Watchlist, purchases and imported files live in this browser's storage.
- Before publishing publicly, check the data providers' terms and SEBI/AMFI rules for investment content.

## Layout
    src/lib/finance   pure calculation functions
    src/lib/data      MFapi, AMFI and spreadsheet parsers
    src/components    layout, charts, fund picker, form controls
    src/pages         one file per tool group
    tests             calculation and parser tests
    .claude/skills    ui-ux-pro-max design skill (MIT, nextlevelbuilder)
