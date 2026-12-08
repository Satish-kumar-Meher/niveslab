import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, X } from 'lucide-react';
import { Plan, SchemeHit, matchesPlan, searchSchemes, shortName } from '../lib/data/mfapi';
import { useDebounced, useFund } from '../lib/hooks';
import { Segmented } from './ui';
import { COLORS } from './charts';

export function FundSearch({ onPick, label = 'Search a mutual fund', disabled }: { onPick: (h: SchemeHit) => void; label?: string; disabled?: boolean }) {
  const id = useId();
  const [text, setText] = useState('');
  const [plan, setPlan] = useState<Plan>('direct');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const q = useDebounced(text.trim());
  const { data, isFetching, error } = useQuery({
    queryKey: ['search', q], queryFn: ({ signal }) => searchSchemes(q, signal), enabled: q.length >= 3, staleTime: 3_600_000,
  });
  const hits = (data ?? []).filter((h) => matchesPlan(h.schemeName, plan)).slice(0, 40);
  const choose = (h: SchemeHit) => { onPick(h); setText(''); setOpen(false); };

  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="relative min-w-0 flex-1 basis-64" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
        <label htmlFor={id} className="mb-1 block text-sm text-sub">{label}</label>
        <Search className="pointer-events-none absolute bottom-3.5 left-3 h-4 w-4 text-sub" aria-hidden />
        <input
          id={id} className="input pl-9" role="combobox" aria-expanded={open} aria-controls={`${id}-list`} autoComplete="off"
          aria-activedescendant={open && hits[active] ? `${id}-${active}` : undefined}
          placeholder="At least 3 letters, e.g. flexi cap" value={text} disabled={disabled}
          onFocus={() => setOpen(true)}
          onChange={(e) => { setText(e.target.value); setOpen(true); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, hits.length - 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            else if (e.key === 'Enter' && open && hits[active]) { e.preventDefault(); choose(hits[active]); }
            else if (e.key === 'Escape') setOpen(false);
          }}
        />
        {open && q.length >= 3 && (
          <ul id={`${id}-list`} role="listbox" className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-line bg-card p-1 shadow-xl">
            {isFetching && <li className="p-3 text-sm text-sub">Searching</li>}
            {error && <li className="p-3 text-sm text-down">Search failed. Check your connection.</li>}
            {!isFetching && !error && !hits.length && <li className="p-3 text-sm text-sub">No {plan} growth plans match. Try another name or switch plan.</li>}
            {hits.map((h, i) => (
              <li key={h.schemeCode} id={`${id}-${i}`} role="option" aria-selected={i === active}>
                <button type="button" tabIndex={-1} onClick={() => choose(h)} onMouseEnter={() => setActive(i)}
                  className={`block w-full rounded-md px-3 py-2 text-left text-sm ${i === active ? 'bg-muted' : ''}`}>{h.schemeName}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Segmented label="Plan type" value={plan} onChange={setPlan} options={[{ value: 'direct', label: 'Direct' }, { value: 'regular', label: 'Regular' }]} />
    </div>
  );
}

function Chip({ code, color, onRemove }: { code: number; color: string; onRemove: () => void }) {
  const { data, isError } = useFund(code);
  const name = data ? shortName(data.meta.scheme_name) : isError ? `Scheme ${code} (failed to load)` : `Loading ${code}`;
  return (
    <li className="flex max-w-full items-center gap-2 rounded-full border border-line bg-muted py-1 pl-3 pr-1 text-sm">
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
      <span className="truncate">{name}</span>
      <button type="button" onClick={onRemove} aria-label={`Remove ${name}`} className="rounded-full p-1.5 hover:bg-line"><X className="h-4 w-4" /></button>
    </li>
  );
}

export function FundPicker({ codes, onChange, max }: { codes: number[]; onChange: (c: number[]) => void; max: number }) {
  const full = max > 1 && codes.length >= max;
  return (
    <div className="panel">
      <FundSearch
        label={max === 1 ? 'Choose a fund' : `Add funds (${codes.length} of ${max})`}
        disabled={full}
        onPick={(h) => onChange(max === 1 ? [h.schemeCode] : [...new Set([...codes, h.schemeCode])])}
      />
      {codes.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2">
          {codes.map((c, i) => <Chip key={c} code={c} color={COLORS[i % COLORS.length]} onRemove={() => onChange(codes.filter((x) => x !== c))} />)}
        </ul>
      )}
    </div>
  );
}
