// Captures read-only API responses from a running, freshly-seeded FITCORE API into
// client/public/demo/*.json. Those snapshots power guest mode and the static GitHub Pages build.
//
//   cd server && npm run db:seed && npm start      (in another terminal)
//   cd client && npm run capture-demo
import fs from 'node:fs';
import path from 'node:path';
import { demoKey } from '../src/lib/demoKey.js';

const API = process.env.API_URL || 'http://localhost:4000/api';
const OUT = path.resolve('public/demo');
const PASSWORD = 'Demo@1234';
const ACCOUNTS = { SUPER_ADMIN: 'superadmin@fitcore.app', GYM_ADMIN: 'owner@ironpulse.in', TRAINER: 'trainer@ironpulse.in', MEMBER: 'member@ironpulse.in' };
// Never ship credentials-like fields, even fake ones.
const STRIP = new Set(['passwordHash', 'resetToken', 'resetTokenExp', 'inviteToken', 'tokenHash', 'razorpaySignature']);

const isoDate = (d) => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const startOfDay = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const clean = (v) => (Array.isArray(v) ? v.map(clean) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => !STRIP.has(k)).map(([k, x]) => [k, clean(x)])) : v);

async function login(email) {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: PASSWORD }) });
  if (!r.ok) throw new Error(`login ${email}: ${r.status}`);
  return (await r.json()).accessToken;
}

function store(token) {
  const responses = {};
  const get = async (p, params) => {
    const key = demoKey(p, params);
    if (key in responses) return responses[key];
    const qs = new URLSearchParams(Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => [k, String(v)])).toString();
    const r = await fetch(`${API}${p}${qs ? `?${qs}` : ''}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
    if (!r.ok) { console.warn(`  skip ${r.status} ${key}`); return null; }
    const data = clean(await r.json());
    responses[key] = data;
    return data;
  };
  return { responses, get };
}

async function shared(s) {
  for (const limit of [1, 8, 50, 100]) await s.get('/notifications', { limit });
  await s.get('/specializations');
  await s.get('/tickets');
  const contacts = (await s.get('/messages/contacts')) || [];
  const threads = (await s.get('/messages/threads')) || [];
  for (const id of new Set([...threads.map((t) => t.user.id), ...contacts.map((c) => c.id)])) await s.get(`/messages/${id}`);
}

async function capturePublic() {
  const s = store();
  for (const p of ['/public/stats', '/public/meta', '/public/plans', '/public/specializations', '/public/content', '/public/testimonials']) await s.get(p);
  await s.get('/public/gyms', { featured: 1, pageSize: 3 });
  await s.get('/public/gyms', { pageSize: 50 });
  const gyms = await s.get('/public/gyms', { page: 1 });
  for (const g of gyms.items) await s.get(`/public/gyms/${g.slug}`);
  await s.get('/public/trainers', { pageSize: 3, sort: 'rating' });
  const trainers = await s.get('/public/trainers', { page: 1, sort: 'rating' });
  for (const t of trainers.items) await s.get(`/public/trainers/${t.id}`);
  for (const sp of (await s.get('/public/specializations')) || []) await s.get('/public/trainers', { category: sp.slug, page: 1, sort: 'rating' });
  await s.get('/public/classes', { pageSize: 3 });
  const classes = await s.get('/public/classes', { page: 1 });
  for (let i = 0; i < 7; i++) await s.get('/public/classes', { date: isoDate(addDays(new Date(), i)), page: 1 });
  for (const c of classes.categories || []) await s.get('/public/classes', { category: c, page: 1 });
  return s.responses;
}

async function captureSuper(s) {
  for (const p of ['/super-admin/dashboard', '/super-admin/analytics', '/super-admin/plans', '/super-admin/commission', '/super-admin/settings/general', '/super-admin/settings/website', '/super-admin/specializations', '/super-admin/exercise-categories', '/super-admin/exercises', '/super-admin/templates', '/super-admin/roles', '/super-admin/contact-messages']) await s.get(p);
  const gyms = await s.get('/super-admin/gyms', { page: 1 });
  for (const st of ['PENDING', 'APPROVED', 'SUSPENDED', 'REJECTED']) await s.get('/super-admin/gyms', { page: 1, status: st });
  for (const g of gyms.items) await s.get(`/super-admin/gyms/${g.id}`);
  const users = await s.get('/super-admin/users', { page: 1 });
  for (let p = 2; p <= users.pages; p++) await s.get('/super-admin/users', { page: p });
  for (const role of ['SUPER_ADMIN', 'GYM_ADMIN', 'TRAINER', 'MEMBER']) await s.get('/super-admin/users', { page: 1, role });
  for (const st of ['ACTIVE', 'BLOCKED', 'PENDING']) await s.get('/super-admin/users', { page: 1, status: st });
  for (const u of users.items) await s.get(`/super-admin/users/${u.id}/history`);
  await s.get('/super-admin/trainers', { page: 1 });
  for (const st of ['ACTIVE', 'PENDING_APPROVAL', 'INVITED']) await s.get('/super-admin/trainers', { page: 1, status: st });
  await s.get('/super-admin/subscriptions', { page: 1 });
  await s.get('/super-admin/subscriptions', { page: 1, expiring: 1 });
  for (const st of ['ACTIVE', 'TRIALING', 'EXPIRED', 'CANCELLED']) await s.get('/super-admin/subscriptions', { page: 1, status: st });
  const pays = await s.get('/super-admin/payments', { page: 1 });
  for (let p = 2; p <= pays.pages; p++) await s.get('/super-admin/payments', { page: p });
  for (const st of ['PAID', 'FAILED', 'REFUNDED']) await s.get('/super-admin/payments', { page: 1, status: st });
  const logs = await s.get('/super-admin/audit-logs', { page: 1 });
  for (let p = 2; p <= Math.min(logs.pages, 3); p++) await s.get('/super-admin/audit-logs', { page: p });
}

async function captureAdmin(s) {
  for (const p of [0, 1]) await s.get('/admin/onboarding', { p });
  for (const p of ['/admin/onboarding', '/admin/dashboard', '/admin/gym', '/admin/billing', '/admin/branches', '/admin/leaves', '/admin/membership-plans', '/admin/coupons', '/admin/classes', '/admin/schedules', '/admin/expenses', '/admin/reports', '/admin/leads', '/admin/campaigns', '/admin/challenges', '/admin/leaderboard', '/admin/equipment', '/admin/tickets', '/admin/announcements', '/admin/reviews', '/admin/payroll']) await s.get(p);
  await s.get('/admin/payroll', { period: new Date().toISOString().slice(0, 7) });
  const trainers = await s.get('/admin/trainers');
  await s.get('/admin/trainers', { status: 'ACTIVE' });
  for (const t of trainers) await s.get(`/admin/trainers/${t.id}`);
  const members = await s.get('/admin/members', { page: 1 });
  for (let p = 2; p <= members.pages; p++) await s.get('/admin/members', { page: p });
  for (const st of ['active', 'expiring', 'frozen', 'inactive']) await s.get('/admin/members', { page: 1, status: st });
  await s.get('/admin/members', { pageSize: 6, status: 'active' });
  const all = await s.get('/admin/members', { pageSize: 100 });
  for (const m of all.items) await s.get(`/admin/members/${m.id}`);
  await s.get('/admin/bookings', { page: 1, upcoming: 1 });
  await s.get('/admin/bookings', { page: 1 });
  for (const st of ['CONFIRMED', 'PENDING', 'ATTENDED', 'CANCELLED', 'NO_SHOW']) { await s.get('/admin/bookings', { page: 1, status: st, upcoming: 1 }); await s.get('/admin/bookings', { page: 1, status: st }); }
  await s.get('/admin/attendance', { from: isoDate(addDays(new Date(), -6)), page: 1, to: isoDate(new Date()) });
  await s.get('/admin/payments', { page: 1 });
  for (const st of ['PAID', 'CREATED', 'FAILED', 'REFUNDED']) await s.get('/admin/payments', { page: 1, status: st });
  for (const pu of ['MEMBERSHIP', 'CLASS_BOOKING', 'PERSONAL_TRAINING']) await s.get('/admin/payments', { page: 1, purpose: pu });
}

async function captureTrainer(s) {
  for (const p of ['/trainer/dashboard', '/trainer/profile', '/trainer/branches', '/trainer/availability', '/trainer/sessions', '/trainer/members', '/trainer/exercises', '/trainer/exercise-categories', '/trainer/nutrition', '/trainer/progress', '/trainer/earnings', '/trainer/reviews']) await s.get(p);
  for (const st of ['REQUESTED', 'ACCEPTED']) await s.get('/trainer/sessions', { status: st });
  const classes = await s.get('/trainer/classes');
  const scheduleIds = new Set(classes.flatMap((c) => c.schedules.map((x) => x.id)));
  for (const off of [-1, 0, 1, 2]) {
    const from = startOfDay(); from.setDate(from.getDate() + off * 7);
    const to = new Date(from); to.setDate(to.getDate() + 7);
    const r = await s.get('/trainer/schedule', { from: from.toISOString(), to: to.toISOString() });
    r.classes.forEach((c) => scheduleIds.add(c.id));
  }
  for (const id of scheduleIds) await s.get(`/trainer/schedules/${id}`);
  for (const m of (await s.get('/trainer/members')) || []) await s.get(`/trainer/members/${m.id}`);
  const plans = await s.get('/trainer/workouts');
  for (const p of plans) await s.get(`/trainer/workouts/${p.id}`);
  for (let i = 1; i <= 7; i++) await s.get('/trainer/slots', { date: isoDate(addDays(new Date(), i)), duration: 60 });
}

async function captureMember(s) {
  for (const p of ['/member/dashboard', '/member/profile', '/member/sessions', '/member/bookings', '/member/workouts', '/member/workouts/history', '/member/progress', '/member/membership', '/member/payments', '/member/attendance', '/member/leaderboard', '/member/achievements']) await s.get(p);
  const trainers = await s.get('/member/trainers');
  await s.get('/member/trainers', { favorites: '1' });
  for (let i = 0; i < 10; i++) await s.get('/member/classes', { date: isoDate(addDays(new Date(), i)) });
  for (let i = 0; i < 7; i++) await s.get('/member/nutrition', { date: isoDate(addDays(new Date(), -i)) });
  for (const t of trainers) for (let i = 1; i <= 10; i++) await s.get(`/member/trainers/${t.id}/slots`, { date: isoDate(addDays(new Date(), i)), duration: 60 });
}

fs.mkdirSync(OUT, { recursive: true });
const capturedAt = new Date().toISOString();
const write = (name, payload) => { fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify({ capturedAt, ...payload })); console.log(`✓ ${name}.json  ${(fs.statSync(path.join(OUT, `${name}.json`)).size / 1024).toFixed(0)} kB, ${Object.keys(payload.responses).length} responses`); };

write('public', { responses: await capturePublic() });
const capturers = { SUPER_ADMIN: captureSuper, GYM_ADMIN: captureAdmin, TRAINER: captureTrainer, MEMBER: captureMember };
for (const [role, email] of Object.entries(ACCOUNTS)) {
  const token = await login(email);
  const s = store(token);
  const me = (await s.get('/auth/me')).user;
  await shared(s);
  await capturers[role](s);
  write(role.toLowerCase(), { me, responses: s.responses });
}
