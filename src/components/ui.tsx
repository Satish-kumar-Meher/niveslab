import { ReactNode, useId, useState } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';

export function PageHeader({ title, intro, children }: { title: string; intro: string; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="max-w-2xl">
        <h1>{title}</h1>
        <p className="mt-2 text-sub">{intro}</p>
      </div>
      {children}
    </header>
  );
}

export function Panel({ title, action, children, className = '' }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`panel ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2>{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export type StatItem = { label: string; value: string; hint?: string; tone?: string };
export function Stats({ items }: { items: StatItem[] }) {
  return (
    <dl className="flex flex-wrap gap-px overflow-hidden rounded-2xl border border-line bg-line">
      {items.map((s) => (
        <div key={s.label} className="min-w-0 flex-1 basis-[calc(50%-1px)] bg-card p-4 md:basis-40">
          <dt className="text-sm text-sub">{s.label}</dt>
          <dd className={`num mt-1 break-words text-lg font-semibold sm:text-xl ${s.tone ?? ''}`}>{s.value}</dd>
          {s.hint && <dd className="mt-1 text-xs text-sub">{s.hint}</dd>}
        </div>
      ))}
    </dl>
  );
}

/** Numeric input that lets the person clear and retype, and clamps on blur. */
export function NumberField({ label, value, onChange, min = 0, max = 1e11, step = 1, suffix, slider }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string;
  slider?: [number, number];
}) {
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm text-sub">{label}{suffix ? ` (${suffix})` : ''}</label>
      <input
        id={id} type="number" inputMode="decimal" className="input num" min={min} max={max} step={step}
        value={draft ?? value}
        onChange={(e) => {
          setDraft(e.target.value);
          const v = Number(e.target.value);
          if (e.target.value !== '' && v >= min && v <= max) onChange(v);
        }}
        onBlur={() => { if (draft !== null && draft !== '') onChange(clamp(Number(draft))); setDraft(null); }}
      />
      {slider && (
        <input type="range" aria-label={label} className="mt-2 h-6 w-full accent-[rgb(var(--accent))]" min={slider[0]} max={slider[1]} step={step}
          value={value} onChange={(e) => { setDraft(null); onChange(Number(e.target.value)); }} />
      )}
    </div>
  );
}

export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm text-sub">{label}</label>
      <input id={id} type="date" className="input" value={value} onChange={(e) => e.target.value && onChange(e.target.value)} />
    </div>
  );
}

export function Select<T extends string | number>({ label, value, onChange, options }: {
  label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[];
}) {
  const id = useId();
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-sm text-sub">{label}</label>
      <select id={id} className="input" value={value}
        onChange={(e) => onChange((typeof value === 'number' ? Number(e.target.value) : e.target.value) as T)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

export function Segmented<T extends string | number>({ label, value, onChange, options }: {
  label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[];
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap rounded-lg border border-line p-1">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={`min-h-9 rounded-md px-3 text-sm font-medium transition-colors ${o.value === value ? 'bg-accent text-onaccent' : 'text-sub hover:text-fg'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const Loading = ({ text = 'Loading NAV history' }: { text?: string }) => (
  <div role="status" className="panel flex min-h-40 items-center justify-center gap-3 text-sub">
    <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {text}
  </div>
);
export const ErrorBox = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <div role="alert" className="panel flex flex-wrap items-center gap-3 border-down/50">
    <AlertTriangle className="h-5 w-5 text-down" aria-hidden />
    <p className="min-w-0 flex-1">{message === 'Failed to fetch' ? 'Could not reach the data service. Check your connection and try again.' : message}</p>
    {onRetry && <button className="btn" onClick={onRetry}>Retry</button>}
  </div>
);
export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => (
  <div className="panel flex min-h-48 flex-col items-center justify-center gap-2 border-dashed text-center">
    <p className="text-lg font-semibold">{title}</p>
    <div className="max-w-md text-sub">{children}</div>
  </div>
);
export const Note = ({ children }: { children: ReactNode }) => <p className="mt-3 max-w-3xl text-sm text-sub">{children}</p>;
export const Table = ({ children, caption }: { children: ReactNode; caption: string }) => (
  <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
    <table className="tbl"><caption className="sr-only">{caption}</caption>{children}</table>
  </div>
);
