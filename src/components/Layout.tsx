import { Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { TOOL_GROUPS } from '../tools';
import { useStored } from '../lib/hooks';
import { Loading } from './ui';

export default function Layout() {
  const [theme, setTheme] = useStored<'dark' | 'light'>('theme', 'dark');
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => { document.documentElement.classList.toggle('dark', theme === 'dark'); }, [theme]);
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);

  const nav = (
    <nav aria-label="Tools" className="space-y-5 pb-6">
      {TOOL_GROUPS.map((g) => (
        <div key={g.title}>
          <p className="mb-1 px-3 text-sm font-semibold">{g.title}</p>
          {g.tools.map((t) => (
            <NavLink key={t.path} to={t.path}
              className={({ isActive }) => `flex min-h-10 items-center gap-3 rounded-lg px-3 text-sm transition-colors ${isActive ? 'bg-accent/15 font-medium text-fg' : 'text-sub hover:bg-muted hover:text-fg'}`}>
              <t.icon className="h-4 w-4 shrink-0" aria-hidden /> {t.name}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-card focus:p-3">Skip to content</a>
      <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-line bg-bg/95 px-4 backdrop-blur">
        <button className="btn !px-3 lg:hidden" aria-label="Toggle menu" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
        <Link to="/" className="flex items-center gap-2 text-lg font-bold">
          <img src="/favicon.svg" alt="" className="h-8 w-8" /> NiveshLab
        </Link>
        <div className="ml-auto flex gap-2">
          <Link to="/funds" className="btn hidden sm:inline-flex">Look up a fund</Link>
          <button className="btn !px-3" aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </div>
      </header>
      <div className="mx-auto flex max-w-[1440px]">
        <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-64 shrink-0 overflow-y-auto border-r border-line p-3 lg:block">{nav}</aside>
        {open && <div className="fixed inset-x-0 bottom-0 top-16 z-30 overflow-y-auto bg-bg p-4 lg:hidden">{nav}</div>}
        <div className="min-w-0 flex-1">
          <main id="main" className="space-y-5 px-4 py-6 sm:px-6 lg:px-8">
            <Suspense fallback={<Loading text="Loading tool" />}><Outlet /></Suspense>
          </main>
          <footer className="border-t border-line px-4 py-6 text-sm text-sub sm:px-6 lg:px-8">
            <p className="max-w-3xl">
              NiveshLab is a research and illustration tool, not investment advice. Mutual fund investments are subject to market risks; read all
              scheme related documents carefully. Past performance may not be sustained. NAV data comes from MFapi.in and AMFI and can contain errors
              or delays, so confirm figures with the fund house before acting.
            </p>
          </footer>
        </div>
      </div>
    </div>
  );
}
