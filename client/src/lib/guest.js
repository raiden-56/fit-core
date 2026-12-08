// Guest mode & static (no-backend) data layer.
//
// Guest mode lets anyone explore FITCORE as a Super Admin, Gym Owner, Trainer or Member
// using snapshots of real API responses (public/demo/*.json, made by scripts/capture-demo.mjs).
// It is read-only: GET requests are answered from the snapshot, writes are refused politely.
//
// The GitHub Pages build (VITE_STATIC_DEMO=true) has no API at all, so every request –
// including the public website – goes through this layer.
import { demoKey } from './demoKey';

export const STATIC_DEMO = import.meta.env.VITE_STATIC_DEMO === 'true';
const KEY = 'fc_guest_role';
export const GUEST_ROLES = ['SUPER_ADMIN', 'GYM_ADMIN', 'TRAINER', 'MEMBER'];
export const DEMO_EMAILS = { 'superadmin@fitcore.app': 'SUPER_ADMIN', 'owner@ironpulse.in': 'GYM_ADMIN', 'trainer@ironpulse.in': 'TRAINER', 'member@ironpulse.in': 'MEMBER' };

export const getGuestRole = () => { try { return sessionStorage.getItem(KEY); } catch { return null; } };
export const setGuestRole = (role) => { try { if (role) sessionStorage.setItem(KEY, role); else sessionStorage.removeItem(KEY); } catch { /* private mode */ } };
export const isGuest = () => Boolean(getGuestRole());
export const usesSnapshots = () => STATIC_DEMO || isGuest();

// ───────── Snapshot loading ─────────
const cache = {};
function loadScope(scope) {
  if (!cache[scope]) {
    cache[scope] = fetch(`${import.meta.env.BASE_URL}demo/${scope}.json`).then((r) => {
      if (!r.ok) throw new Error(`Demo data missing (${scope})`);
      return r.json();
    });
  }
  return cache[scope];
}

// Dates are rolled forward by whole weeks so the demo always looks current
// (whole weeks keep weekly class timetables on the right weekdays).
const WEEK = 7 * 864e5;
const deltaFor = (capturedAt) => Math.max(0, Math.round((Date.now() - new Date(capturedAt).getTime()) / WEEK)) * WEEK;
const ISO_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const shiftDay = (s, ms) => new Date(new Date(`${s}T00:00:00Z`).getTime() + ms).toISOString().slice(0, 10);
function shiftValue(v, ms) {
  if (typeof v === 'string') {
    if (ISO_TS.test(v)) return new Date(new Date(v).getTime() + ms).toISOString();
    if (ISO_DAY.test(v)) return shiftDay(v, ms);
    return v;
  }
  if (Array.isArray(v)) return v.map((x) => shiftValue(x, ms));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, shiftValue(x, ms)]));
  return v;
}

export async function loadGuestUser(role) {
  const snap = await loadScope(role.toLowerCase());
  return shiftValue(snap.me, deltaFor(snap.capturedAt));
}

// ───────── Request handling ─────────
const textFilter = (data, q) => {
  const needle = q.toLowerCase();
  const match = (x) => JSON.stringify(x).toLowerCase().includes(needle);
  if (Array.isArray(data)) return data.filter(match);
  if (data && Array.isArray(data.items)) { const items = data.items.filter(match); return { ...data, items, total: items.length, pages: 1, page: 1 }; }
  return data;
};

/** Find the best snapshot for a request, falling back to looser variants of its query. */
function lookup(responses, path, params) {
  const exact = demoKey(path, params);
  if (exact in responses) return { data: responses[exact] };
  const rest = { ...params };
  const q = rest.q; delete rest.q;
  let key = demoKey(path, rest);
  if (key in responses) return { data: responses[key], q };
  for (const k of Object.keys(rest)) {
    delete rest[k];
    key = demoKey(path, rest);
    if (key in responses) return { data: responses[key], q };
  }
  return null;
}

class GuestError extends Error {
  constructor(status, code, message, config) {
    super(message);
    this.isAxiosError = true;
    this.config = config;
    this.response = { status, data: { error: { code, message } }, headers: {}, config };
  }
}

const READ_ONLY = STATIC_DEMO
  ? 'This GitHub Pages demo has no backend, so changes aren’t saved. Run FITCORE with its API (see the README) to try it for real.'
  : 'Guest mode is read-only – changes aren’t saved. Sign in with a real account to make changes.';

const FAQ = [
  [/(chest pain|heart|injur|surgery|pregnan|diabet|blood pressure|asthma|dizz|faint)/i, 'That sounds health-related. I can’t give medical advice – please check with a doctor or physiotherapist before training, and tell your trainer.'],
  [/protein/i, 'Most active adults do well with about 1.6–2.2 g of protein per kg of body weight per day, spread across meals – dal, paneer, eggs, chicken, fish, curd and soy are easy sources.'],
  [/(lose|loss|fat|weight)/i, 'Fat loss comes from a modest calorie deficit (~300–500 kcal/day), enough protein, strength training 3–4×/week and 7–10k steps daily. Aim for 0.5–1% of body weight per week.'],
  [/(muscle|gain|bulk)/i, 'To build muscle: train each muscle twice a week with progressive overload, eat a small surplus (~200–300 kcal), get ~2 g/kg protein and sleep 7–9 hours.'],
  [/(warm ?up)/i, 'Warm up 5–10 minutes: light cardio, dynamic mobility for the joints you’ll use, then 1–2 lighter sets of your first exercise.'],
  [/(sleep|rest|recover|sore)/i, 'Recovery matters: 7–9 hours of sleep, 1–2 rest days a week and a deload every 4–8 weeks. Normal soreness fades in 1–3 days; sharp pain doesn’t – stop and get it checked.'],
];

export async function guestAdapter(config) {
  const method = (config.method || 'get').toLowerCase();
  const path = (config.url || '').replace(/^https?:\/\/[^/]+/, '').replace(/^\/api/, '').split('?')[0];
  const respond = (data, status = 200) => ({ data, status, statusText: 'OK', headers: {}, config, request: null });

  if (method !== 'get') {
    if (path === '/ai/chat') {
      const msgs = typeof config.data === 'string' ? JSON.parse(config.data).messages : config.data?.messages || [];
      const last = msgs[msgs.length - 1]?.content || '';
      const hit = FAQ.find(([rx]) => rx.test(last));
      return respond({ source: 'rules', reply: hit ? hit[1] : 'I can help with workouts, technique, nutrition basics and recovery. Try asking about protein, fat loss, muscle gain or warm-ups.' });
    }
    if (path === '/auth/logout' || path.startsWith('/notifications')) return respond({ ok: true });
    if (path === '/member/membership/quote' && getGuestRole() === 'MEMBER') {
      const body = typeof config.data === 'string' ? JSON.parse(config.data) : config.data || {};
      const snap = await loadScope('member');
      const plan = snap.responses['/member/membership']?.plans.find((p) => p.id === body.planId);
      if (plan) return respond({ planPrice: plan.price, discount: 0, credit: 0, amount: plan.price, coupon: null });
    }
    throw new GuestError(403, 'GUEST_READ_ONLY', READ_ONLY, config);
  }
  if (config.responseType === 'blob') throw new GuestError(403, 'GUEST_READ_ONLY', 'Downloads (invoices, CSV, Excel) need the FITCORE API – they’re disabled in guest mode.', config);

  const role = getGuestRole();
  const scope = path.startsWith('/public/') ? 'public' : role ? role.toLowerCase() : null;
  if (!scope) throw new GuestError(401, 'UNAUTHORIZED', 'Please choose a guest role', config);
  const snap = await loadScope(scope);
  const delta = deltaFor(snap.capturedAt);
  // Shift date-like query params back to the capture's timeline before lookup.
  const params = Object.fromEntries(Object.entries(config.params || {}).map(([k, v]) => [k, typeof v === 'string' ? shiftValue(v, -delta) : v]));
  if (path === '/auth/me') return respond({ user: shiftValue(snap.me, delta) });
  const hit = lookup(snap.responses, path, params);
  if (!hit) throw new GuestError(404, 'NOT_IN_DEMO', 'This view isn’t part of the guest demo data.', config);
  const data = hit.q ? textFilter(hit.data, hit.q) : hit.data;
  return respond(shiftValue(structuredClone(data), delta));
}
