// Integration tests against a real PostgreSQL test database (fitcore_test).
// Run: npm test   (globalSetup migrates + seeds the test DB first)
import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import crypto from 'node:crypto';
import { createApp } from '../src/app.js';
import { prisma } from '../src/lib/prisma.js';
import { bookClass } from '../src/services/booking.js';

const app = createApp();
const PASSWORD = 'Demo@1234';
const tokens = {};

async function login(email) {
  const r = await request(app).post('/api/auth/login').send({ email, password: PASSWORD });
  expect(r.status).toBe(200);
  return r.body.accessToken;
}
const as = (role) => ({ Authorization: `Bearer ${tokens[role]}` });

beforeAll(async () => {
  tokens.super = await login('superadmin@fitcore.app');
  tokens.admin = await login('owner@ironpulse.in');
  tokens.zenAdmin = await login('owner@zenflow.in');
  tokens.trainer = await login('trainer@ironpulse.in');
  tokens.member = await login('member@ironpulse.in');
  tokens.zenMember = await login('member@zenflow.in');
});

describe('Authentication', () => {
  it('rejects bad credentials', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: 'member@ironpulse.in', password: 'wrong-password1' });
    expect(r.status).toBe(401);
  });
  it('requires a token for protected routes', async () => {
    expect((await request(app).get('/api/member/dashboard')).status).toBe(401);
  });
  it('rejects a tampered token', async () => {
    const r = await request(app).get('/api/member/dashboard').set('Authorization', `Bearer ${tokens.member}x`);
    expect(r.status).toBe(401);
  });
  it('registers a member, returns a token and sets a refresh cookie', async () => {
    const email = `t${crypto.randomBytes(4).toString('hex')}@example.com`;
    const r = await request(app).post('/api/auth/register').send({ name: 'Test Member', email, password: 'Passw0rd!', accountType: 'MEMBER', gymSlug: 'ironpulse-fitness' });
    expect(r.status).toBe(201);
    expect(r.body.accessToken).toBeTruthy();
    expect(r.body.user.role).toBe('MEMBER');
    expect(r.body.user.passwordHash).toBeUndefined();
    const cookie = r.headers['set-cookie'].find((c) => c.startsWith('fc_refresh='));
    expect(cookie).toMatch(/HttpOnly/i);
    // Refresh token rotation: first use works; an immediate parallel re-use (two tabs) is tolerated…
    const c = cookie.split(';')[0];
    expect((await request(app).post('/api/auth/refresh').set('Cookie', c)).status).toBe(200);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', c)).status).toBe(200);
    // …but re-use after the grace window is treated as theft and revokes every session.
    const hash = crypto.createHash('sha256').update(decodeURIComponent(c.split('=')[1])).digest('hex');
    await prisma.refreshToken.update({ where: { tokenHash: hash }, data: { revokedAt: new Date(Date.now() - 120_000) } });
    expect((await request(app).post('/api/auth/refresh').set('Cookie', c)).status).toBe(401);
    expect(await prisma.refreshToken.count({ where: { user: { email }, revokedAt: null } })).toBe(0);
  });
  it('a logged-out refresh token cannot be used again', async () => {
    const r = await request(app).post('/api/auth/login').send({ email: 'member@ironpulse.in', password: PASSWORD });
    const c = r.headers['set-cookie'].find((x) => x.startsWith('fc_refresh=')).split(';')[0];
    await request(app).post('/api/auth/logout').set('Cookie', c);
    expect((await request(app).post('/api/auth/refresh').set('Cookie', c)).status).toBe(401);
  });
  it('enforces password strength', async () => {
    const r = await request(app).post('/api/auth/register').send({ name: 'Weak', email: 'weak@example.com', password: 'short', accountType: 'GYM_OWNER' });
    expect(r.status).toBe(400);
  });
});

describe('Role permissions', () => {
  it.each([
    ['member', '/api/admin/dashboard'], ['member', '/api/trainer/dashboard'], ['member', '/api/super-admin/dashboard'],
    ['trainer', '/api/admin/members'], ['trainer', '/api/super-admin/gyms'], ['admin', '/api/super-admin/dashboard'], ['admin', '/api/member/dashboard'],
  ])('%s cannot access %s', async (role, path) => {
    expect((await request(app).get(path).set(as(role))).status).toBe(403);
  });
  it.each([['super', '/api/super-admin/dashboard'], ['admin', '/api/admin/dashboard'], ['trainer', '/api/trainer/dashboard'], ['member', '/api/member/dashboard']])('%s can access own dashboard', async (role, path) => {
    expect((await request(app).get(path).set(as(role))).status).toBe(200);
  });
});

describe('Gym tenant isolation', () => {
  let zenMemberProfileId; let zenPlanId; let ironMemberId;
  beforeAll(async () => {
    const zen = await prisma.gym.findUnique({ where: { slug: 'zen-flow-studio' } });
    zenMemberProfileId = (await prisma.memberProfile.findFirst({ where: { gymId: zen.id } })).id;
    zenPlanId = (await prisma.membershipPlan.findFirst({ where: { gymId: zen.id } })).id;
    const iron = await prisma.gym.findUnique({ where: { slug: 'ironpulse-fitness' } });
    ironMemberId = (await prisma.memberProfile.findFirst({ where: { gymId: iron.id } })).id;
  });
  it('a gym admin only lists their own members', async () => {
    const r = await request(app).get('/api/admin/members?pageSize=100').set(as('admin'));
    const iron = await prisma.gym.findUnique({ where: { slug: 'ironpulse-fitness' } });
    expect(r.status).toBe(200);
    expect(r.body.items.length).toBeGreaterThan(0);
    expect(r.body.items.every((m) => m.gymId === iron.id)).toBe(true);
  });
  it("a gym admin cannot read another gym's member (404, not 403)", async () => {
    expect((await request(app).get(`/api/admin/members/${zenMemberProfileId}`).set(as('admin'))).status).toBe(404);
    expect((await request(app).get(`/api/admin/members/${ironMemberId}`).set(as('zenAdmin'))).status).toBe(404);
  });
  it("a gym admin cannot modify another gym's plan or assign it", async () => {
    expect((await request(app).put(`/api/admin/membership-plans/${zenPlanId}`).set(as('admin')).send({ price: 1 })).status).toBe(404);
    expect((await request(app).post(`/api/admin/members/${ironMemberId}/subscriptions`).set(as('admin')).send({ planId: zenPlanId })).status).toBe(404);
  });
  it('gym payments endpoint never returns SaaS ledger rows', async () => {
    const r = await request(app).get('/api/admin/payments?pageSize=100').set(as('admin'));
    expect(r.body.items.every((p) => p.kind === 'MEMBERSHIP')).toBe(true);
    const s = await request(app).get('/api/super-admin/payments?pageSize=100').set(as('super'));
    expect(s.body.items.every((p) => p.kind === 'SAAS')).toBe(true);
  });
  it('a trainer cannot open a member who is not assigned to them', async () => {
    const arjun = await prisma.trainerProfile.findFirst({ where: { user: { email: 'trainer@ironpulse.in' } } });
    const other = await prisma.memberProfile.findFirst({ where: { trainerId: { not: arjun.id } } });
    expect((await request(app).get(`/api/trainer/members/${other.id}`).set(as('trainer'))).status).toBe(404);
  });
  it("members cannot download another member's invoice", async () => {
    const zenUser = await prisma.user.findUnique({ where: { email: 'member@zenflow.in' } });
    const inv = await prisma.invoice.findFirst({ where: { payment: { userId: zenUser.id } } });
    expect((await request(app).get(`/api/payments/invoices/${inv.id}/pdf`).set(as('member'))).status).toBe(404);
    expect((await request(app).get(`/api/payments/invoices/${inv.id}/pdf`).set(as('zenMember'))).status).toBe(200);
  });
});

describe('Membership workflow', () => {
  it('quotes with a coupon, checks out, pays (demo) and activates + invoices', async () => {
    const plans = await request(app).get('/api/member/membership').set(as('member'));
    const plan = plans.body.plans.find((p) => p.type === 'MONTHLY');
    const q = await request(app).post('/api/member/membership/quote').set(as('member')).send({ planId: plan.id, couponCode: 'NEWYEAR20', mode: 'renew' });
    expect(q.status).toBe(200);
    expect(q.body.amount).toBe(plan.price - Math.round(plan.price * 0.2));
    const before = plans.body.current?.endDate;
    const co = await request(app).post('/api/member/membership/checkout').set(as('member')).send({ planId: plan.id, couponCode: 'NEWYEAR20', mode: 'renew' });
    expect(co.status).toBe(200);
    expect(co.body.mode).toBe('demo');
    const paid = await request(app).post('/api/payments/demo-complete').set(as('member')).send({ paymentId: co.body.paymentId, method: 'upi' });
    expect(paid.body.status).toBe('PAID');
    const payment = await prisma.payment.findUnique({ where: { id: co.body.paymentId }, include: { invoice: true, memberSubscription: true } });
    expect(payment.kind).toBe('MEMBERSHIP');
    expect(payment.invoice).toBeTruthy();
    expect(payment.memberSubscription.status).toBe('ACTIVE');
    if (before) expect(new Date(payment.memberSubscription.startDate).getTime()).toBe(new Date(before).getTime()); // renewal extends
    // Idempotent: completing twice does not create a second invoice.
    await request(app).post('/api/payments/demo-complete').set(as('member')).send({ paymentId: co.body.paymentId });
    expect(await prisma.invoice.count({ where: { paymentId: co.body.paymentId } })).toBe(1);
  });
  it('admin can freeze and unfreeze a membership, extending the end date', async () => {
    const iron = await prisma.gym.findUnique({ where: { slug: 'ironpulse-fitness' } });
    const sub = await prisma.memberSubscription.findFirst({ where: { gymId: iron.id, status: 'ACTIVE', endDate: { gte: new Date() } } });
    expect((await request(app).post(`/api/admin/subscriptions/${sub.id}/freeze`).set(as('admin'))).body.status).toBe('FROZEN');
    const r = await request(app).post(`/api/admin/subscriptions/${sub.id}/unfreeze`).set(as('admin'));
    expect(r.body.status).toBe('ACTIVE');
    expect(new Date(r.body.endDate) > new Date(sub.endDate)).toBe(true);
  });
});

describe('Booking conflicts & capacity', () => {
  it('never overbooks under concurrent requests', async () => {
    const iron = await prisma.gym.findUnique({ where: { slug: 'ironpulse-fitness' } });
    const trainer = await prisma.trainerProfile.findFirst({ where: { gymId: iron.id } });
    const start = new Date(Date.now() + 40 * 864e5); start.setHours(3, 0, 0, 0);
    const cls = await prisma.class.create({ data: { gymId: iron.id, trainerId: trainer.id, name: 'Capacity test', category: 'HIIT', durationMin: 30, maxParticipants: 2, startTime: '03:00', endTime: '03:30', recurrence: 'NONE' } });
    const sch = await prisma.classSchedule.create({ data: { classId: cls.id, gymId: iron.id, startsAt: start, endsAt: new Date(start.getTime() + 30 * 60000), capacity: 2 } });
    const members = await prisma.memberProfile.findMany({ where: { gymId: iron.id, subscriptions: { some: { status: 'ACTIVE', endDate: { gte: new Date() } } } }, include: { user: true }, take: 5 });
    expect(members.length).toBeGreaterThanOrEqual(3);
    const results = await Promise.allSettled(members.map((m) => bookClass(m, m.user, sch.id)));
    const ok = results.filter((r) => r.status === 'fulfilled').length;
    expect(ok).toBe(2);
    expect(results.filter((r) => r.status === 'rejected').every((r) => r.reason.code === 'CLASS_FULL')).toBe(true);
    expect((await prisma.classSchedule.findUnique({ where: { id: sch.id } })).bookedCount).toBe(2);
  });
  it('prevents a member double-booking overlapping classes', async () => {
    const iron = await prisma.gym.findUnique({ where: { slug: 'ironpulse-fitness' } });
    const trainers = await prisma.trainerProfile.findMany({ where: { gymId: iron.id }, take: 2 });
    const start = new Date(Date.now() + 41 * 864e5); start.setHours(4, 0, 0, 0);
    const mk = async (t, name) => {
      const c = await prisma.class.create({ data: { gymId: iron.id, trainerId: t.id, name, category: 'Yoga', durationMin: 60, maxParticipants: 10, startTime: '04:00', endTime: '05:00', recurrence: 'NONE' } });
      return prisma.classSchedule.create({ data: { classId: c.id, gymId: iron.id, startsAt: start, endsAt: new Date(start.getTime() + 3600e3), capacity: 10 } });
    };
    const a = await mk(trainers[0], 'Overlap A'); const b = await mk(trainers[1], 'Overlap B');
    expect((await request(app).post(`/api/member/classes/${a.id}/book`).set(as('member'))).status).toBe(201);
    const second = await request(app).post(`/api/member/classes/${b.id}/book`).set(as('member'));
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('SCHEDULE_CONFLICT');
  });
  it('rejects a PT request outside the trainer availability', async () => {
    const arjun = await prisma.trainerProfile.findFirst({ where: { user: { email: 'trainer@ironpulse.in' } } });
    const d = new Date(Date.now() + 3 * 864e5); d.setHours(2, 0, 0, 0); // 2 AM – never available
    const r = await request(app).post('/api/member/sessions').set(as('member')).send({ trainerId: arjun.id, startsAt: d.toISOString(), durationMin: 60, type: 'CONSULTATION' });
    expect(r.status).toBe(409);
  });
});

describe('Payment webhooks', () => {
  const sign = (body, secret) => crypto.createHmac('sha256', secret).update(body).digest('hex');
  it('rejects webhooks with an invalid signature', async () => {
    const r = await request(app).post('/api/payments/webhook').set('Content-Type', 'application/json').set('x-razorpay-signature', 'bad').send('{"event":"payment.captured"}');
    expect(r.status).toBe(400);
  });
  it('fulfils a payment from a correctly signed webhook (idempotently)', async () => {
    const { env } = await import('../src/config/env.js');
    env.razorpay.webhookSecret = 'whsec_test';
    const member = await prisma.user.findUnique({ where: { email: 'member@ironpulse.in' }, include: { memberProfile: true } });
    const plan = await prisma.membershipPlan.findFirst({ where: { gymId: member.gymId, type: 'QUARTERLY' } });
    const sub = await prisma.memberSubscription.create({ data: { gymId: member.gymId, memberId: member.memberProfile.id, planId: plan.id, status: 'PENDING', startDate: new Date(), endDate: new Date(), amount: plan.price } });
    const orderId = `order_test_${crypto.randomBytes(4).toString('hex')}`;
    const pay = await prisma.payment.create({ data: { kind: 'MEMBERSHIP', purpose: 'MEMBERSHIP', gymId: member.gymId, userId: member.id, memberSubscriptionId: sub.id, amount: plan.price, razorpayOrderId: orderId } });
    const body = JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: `pay_${orderId}`, order_id: orderId, method: 'upi' } } } });
    for (let i = 0; i < 2; i++) {
      const r = await request(app).post('/api/payments/webhook').set('Content-Type', 'application/json').set('x-razorpay-signature', sign(body, 'whsec_test')).send(body);
      expect(r.status).toBe(200);
    }
    const after = await prisma.payment.findUnique({ where: { id: pay.id }, include: { invoice: true } });
    expect(after.status).toBe('PAID');
    expect(after.method).toBe('upi');
    expect(await prisma.invoice.count({ where: { paymentId: pay.id } })).toBe(1);
    expect((await prisma.memberSubscription.findUnique({ where: { id: sub.id } })).status).toBe('ACTIVE');
  });
});

describe('Public API', () => {
  it('only exposes approved gyms', async () => {
    const r = await request(app).get('/api/public/gyms?pageSize=50');
    expect(r.body.items.find((g) => g.slug === 'urban-athletics')).toBeUndefined();
    expect((await request(app).get('/api/public/gyms/urban-athletics')).status).toBe(404);
  });
  it('health check reaches the database', async () => {
    expect((await request(app).get('/api/health')).body.ok).toBe(true);
  });
});

describe('AI assistant (rules engine without API key)', () => {
  it('drafts a workout from the library and flags medical notes', async () => {
    const r = await request(app).post('/api/trainer/ai/workout').set(as('trainer')).send({ goal: 'Muscle gain', level: 'BEGINNER', daysPerWeek: 3, sessionMinutes: 60, notes: 'had knee surgery last year' });
    expect(r.status).toBe(200);
    expect(r.body.plan.days).toHaveLength(3);
    expect(r.body.exercises.length).toBeGreaterThan(5);
    if (r.body.source === 'rules') expect(r.body.plan.safetyNotes[0]).toMatch(/doctor|physiotherapist/i);
  });
  it('never gives medical advice in chat', async () => {
    const r = await request(app).post('/api/ai/chat').set(as('member')).send({ messages: [{ role: 'user', content: 'I have chest pain when running, what medicine should I take?' }] });
    expect(r.status).toBe(200);
    if (r.body.source === 'rules') expect(r.body.reply).toMatch(/doctor/i);
  });
});
