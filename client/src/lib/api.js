import axios from 'axios';
import { usesSnapshots, guestAdapter } from './guest';

export const API_ORIGIN = import.meta.env.VITE_API_URL || '';
export const api = axios.create({ baseURL: `${API_ORIGIN}/api`, withCredentials: true });

// The access token lives in memory only; the refresh token is an httpOnly cookie.
let accessToken = null;
let onAuthLost = () => {};
export const setAccessToken = (t) => { accessToken = t; };
export const getAccessToken = () => accessToken;
export const setOnAuthLost = (fn) => { onAuthLost = fn; };

api.interceptors.request.use((config) => {
  // Guest mode / static GitHub Pages build: answer from bundled demo snapshots.
  if (usesSnapshots()) { config.adapter = guestAdapter; return config; }
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

let refreshing = null;
export function refreshSession() {
  if (!refreshing) {
    refreshing = axios.post(`${API_ORIGIN}/api/auth/refresh`, {}, { withCredentials: true })
      .then((r) => { setAccessToken(r.data.accessToken); return r.data; })
      .finally(() => { setTimeout(() => { refreshing = null; }, 0); });
  }
  return refreshing;
}

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const isAuthCall = original?.url?.startsWith('/auth/');
    if (status === 401 && !original._retry && !isAuthCall && !usesSnapshots()) {
      original._retry = true;
      try {
        await refreshSession();
        return api(original);
      } catch {
        setAccessToken(null);
        onAuthLost();
      }
    }
    return Promise.reject(error);
  },
);

export const errMsg = (e, fallback = 'Something went wrong') => {
  const d = e?.response?.data?.error;
  if (d?.details?.length) return `${d.message}: ${d.details.map((x) => `${x.path ? `${x.path} – ` : ''}${x.message}`).join(', ')}`;
  return d?.message || e?.message || fallback;
};
export const errCode = (e) => e?.response?.data?.error?.code;

/** Download an authenticated file (CSV/XLSX/PDF) by fetching it with the bearer token. */
export async function downloadFile(path, filename, { open = false } = {}) {
  const res = await api.get(path, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  if (open) { window.open(url, '_blank', 'noopener'); return; }
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
