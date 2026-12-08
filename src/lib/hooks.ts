import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { Fund, fetchFund } from './data/mfapi';

const fundQuery = (code: number) => ({
  queryKey: ['fund', code],
  queryFn: ({ signal }: { signal: AbortSignal }) => fetchFund(code, signal),
  staleTime: 3_600_000,
});
export const useFund = (code: number | undefined) => useQuery({ ...fundQuery(code ?? 0), enabled: !!code });

export function useFunds(codes: number[]) {
  const results = useQueries({ queries: codes.map(fundQuery) });
  const funds = results.map((r) => r.data).filter((f): f is Fund => !!f);
  return {
    funds,
    loading: results.some((r) => r.isLoading),
    error: results.find((r) => r.error)?.error as Error | undefined,
    retry: () => results.forEach((r) => r.isError && r.refetch()),
  };
}

/** Selected scheme codes live in the URL so a view can be bookmarked and shared. */
export function useCodes(max: number, param = 'funds'): [number[], (c: number[]) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get(param) ?? '';
  const codes = useMemo(
    () => [...new Set(raw.split(',').map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, max),
    [raw, max],
  );
  const set = useCallback((next: number[]) => {
    setParams((p) => {
      const q = new URLSearchParams(p);
      if (next.length) q.set(param, next.slice(0, max).join(','));
      else q.delete(param);
      return q;
    }, { replace: true });
  }, [setParams, param, max]);
  return [codes, set];
}

export function useStored<T>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => {
    try { const s = localStorage.getItem(key); return s ? (JSON.parse(s) as T) : initial; } catch { return initial; }
  });
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full or blocked */ }
  }, [key, value]);
  return [value, setValue];
}

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}
