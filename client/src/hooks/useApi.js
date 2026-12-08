import { useCallback, useEffect, useRef, useState } from 'react';
import { api, errMsg, errCode } from '../lib/api';
import { useToast } from '../context/ToastContext';

/** GET a resource with loading/error state. Re-fetches when path or params change. */
export function useApi(path, params, { enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(Boolean(path && enabled));
  const [error, setError] = useState(null);
  const key = JSON.stringify(params || {});
  const seq = useRef(0);

  const load = useCallback(async ({ silent } = {}) => {
    if (!path || !enabled) return;
    const n = ++seq.current;
    if (!silent) setLoading(true);
    setError(null);
    try {
      const r = await api.get(path, { params: params || undefined });
      if (n === seq.current) setData(r.data);
    } catch (e) {
      if (n === seq.current) setError({ message: errMsg(e), code: errCode(e), status: e?.response?.status });
    } finally {
      if (n === seq.current) setLoading(false);
    }
  }, [path, key, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);
  return { data, setData, loading, error, refetch: load, reload: () => load({ silent: true }) };
}

/** Wrap a mutation with busy state + success/error toasts. */
export function useAction() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(async (fn, { success, error } = {}) => {
    setBusy(true);
    try {
      const r = await fn();
      if (success) toast.success(typeof success === 'function' ? success(r) : success);
      return r;
    } catch (e) {
      if (errCode(e) === 'GUEST_READ_ONLY') toast.info('Demo mode – not saved', errMsg(e));
      else toast.error(error || 'Action failed', errMsg(e));
      throw e;
    } finally { setBusy(false); }
  }, [toast]);
  return { run, busy };
}

export function useDebounce(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return undefined;
    const fn = () => setReduced(mq.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  return reduced;
}
