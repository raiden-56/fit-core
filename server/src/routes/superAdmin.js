import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { prisma } from '../lib/prisma.js';
import { ah, notFound, badRequest } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { authenticate, authorize, clearPermissionCache } from '../middleware/auth.js';
import { pagination, paged, addDays, slugify, startOfMonth, publicUser, toCsv } from '../lib/utils.js';
import { bucketByMonth, lastMonths } from '../lib/series.js';
import { audit } from '../services/audit.js';
import { notify, notifyMany } from '../services/notify.js';
import { refundPayment } from '../services/payments.js';
import { runAllJobs } from '../jobs/automation.js';
import { env } from '../config/env.js';

const r = Router();
r.use(authenticate, authorize('SUPER_ADMIN'));

const monthlyValue = (s) => (s.billingCycle === 'YEARLY' ? Math.round(s.plan.yearlyPrice / 12) : s.plan.monthlyPrice);

// ───────── Dashboard ─────────
r.get('/dashboard', ah(async (_req, res) => {
  const since = new Date(new Date().getFullYear(), new Date().getMonth() - 11, 1);
  const [gyms, owners, trainers, members, activeSubs, saasPayments, recentGyms, recentUsers, recentTx, activity, pendingGyms] = await Promise.all([
    prisma.gym.count({ where: { deletedAt: null } }),
    prisma.user.count({ where: { role: 'GYM_ADMIN', deletedAt: null } }),
    prisma.trainerProfile.count({ where: { deletedAt: null } }),
    prisma.memberProfile.count({ where: { deletedAt: null } }),
    prisma.gymSubscription.findMany({ where: { status: { in: ['ACTIVE', 'TRIALING'] }, endDate: { gte: new Date() } }, include: { plan: true } }),
    prisma.payment.findMany({ where: { kind: 'SAAS', status: { in: ['PAID', 'PARTIALLY_REFUNDED'] }, paidAt: { gte: since } }, select: { amount: true, paidAt: true } }),
    prisma.gym.findMany({ where: { deletedAt: null }, orderBy: { createdAt: 'desc' }, take: 6, select: { id: true, name: true, city: true, status: true, createdAt: true, logoUrl: true } }),
    prisma.user.findMany({ where: { deletedAt: null }, orderBy: { createdAt: 'desc' }, take: 6, select: { id: true, name: true, email: true, role: true, createdAt: true } }),
    prisma.payment.findMany({ where: { kind: 'SAAS' }, orderBy: { createdAt: 'desc' }, take: 8, include: { gym: { select: { name: true } } } }),
    prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 10, include: { actor: { select: { name: true, role: true } } } }),
    prisma.gym.count({ where: { status: 'PENDING', deletedAt: null } }),
  ]);
  const paidSubs = activeSubs.filter((s) => s.status === 'ACTIVE');
  const mrr = paidSubs.reduce((sum, s) => sum + monthlyValue(s), 0);
  const allSubs = await prisma.gymSubscription.findMany({ where: { createdAt: { gte: since } }, select: { createdAt: true } });
  const totalRevenue = await prisma.payment.aggregate({ where: { kind: 'SAAS', status: { in: ['PAID', 'PARTIALLY_REFUNDED'] } }, _sum: { amount: true } });
  res.json({
    stats: { gyms, owners, trainers, members, activeSubscriptions: activeSubs.length, trialing: activeSubs.length - paidSubs.length, mrr, platformRevenue: totalRevenue._sum.amount || 0, pendingGyms },
    revenueSeries: bucketByMonth(saasPayments, 'paidAt', { valueFn: (p) => p.amount }),
    subscriptionSeries: bucketByMonth(allSubs, 'createdAt'),
    planMix: Object.values(activeSubs.reduce((acc, s) => { acc[s.plan.name] = acc[s.plan.name] || { name: s.plan.name, value: 0 }; acc[s.plan.name].value++; return acc; }, {})),
    recentGyms, recentUsers, recentTransactions: recentTx, activity,
  });
}));

// ───────── Gyms ─────────
r.get('/gyms', ah(async (req, res) => {
  const p = pagination(req.query);
  const where = { deletedAt: null, ...(req.query.status ? { status: req.query.status } : {}), ...(req.query.q ? { OR: [{ name: { contains: req.query.q, mode: 'insensitive' } }, { city: { contains: req.query.q, mode: 'insensitive' } }] } : {}) };
  const [items, total] = await Promise.all([
    prisma.gym.findMany({
      where, skip: p.skip, take: p.take, orderBy: { createdAt: 'desc' },
      include: { owner: { select: { name: true, email: true } }, _count: { select: { members: true, trainers: true, branches: true } }, subscriptions: { orderBy: { endDate: 'desc' }, take: 1, include: { plan: { select: { name: true } } } } },
    }),
    prisma.gym.count({ where }),
  ]);
  res.json(paged(items, total, p));
}));

r.get('/gyms/:id', ah(async (req, res) => {
  const gym = await prisma.gym.findFirst({
    where: { id: req.params.id, deletedAt: null },
    include: { owner: { select: { id: true, name: true, email: true, phone: true } }, branches: { where: { deletedAt: null } }, subscriptions: { orderBy: { createdAt: 'desc' }, include: { plan: true } }, users: { where: { role: 'GYM_ADMIN' }, select: { id: true, name: true, email: true } }, _count: { select: { members: true, trainers: true, classes: true } } },
  });
  if (!gym) throw notFound('Gym not found');
  const [revenue, attendance30, activeMembers] = await Promise.all([
    prisma.payment.aggregate({ where: { gymId: gym.id, kind: 'MEMBERSHIP', status: 'PAID' }, _sum: { amount: true } }),
    prisma.attendance.count({ where: { gymId: gym.id, checkInAt: { gte: addDays(new Date(), -30) } } }),
    prisma.memberSubscription.count({ where: { gymId: gym.id, status: 'ACTIVE', endDate: { gte: new Date() } } }),
  ]);
  res.json({ ...gym, performance: { memberRevenue: revenue._sum.amount || 0, attendance30, activeMembers } });
}));

const gymEdit = z.object({ name: z.string().min(2).optional(), tagline: z.string().optional(), description: z.string().optional(), email: z.string().email().optional(), phone: z.string().optional(), address: z.string().optional(), city: z.string().optional(), state: z.string().optional(), gstNumber: z.string().optional() });
r.patch('/gyms/:id', validate({ body: gymEdit }), ah(async (req, res) => {
  const gym = await prisma.gym.update({ where: { id: req.params.id }, data: req.body });
  await audit(req, 'gym.update', { entity: 'Gym', entityId: gym.id, gymId: gym.id, meta: req.body });
  res.json(gym);
}));

async function setGymStatus(req, status, extra = {}) {
  const gym = await prisma.gym.update({ where: { id: req.params.id }, data: { status, ...extra } });
  await audit(req, `gym.${status.toLowerCase()}`, { entity: 'Gym', entityId: gym.id, gymId: gym.id, meta: extra });
  return gym;
}

r.post('/gyms/:id/approve', ah(async (req, res) => {
  const gym = await setGymStatus(req, 'APPROVED', { rejectionReason: null });
  // Start the free trial if the gym has never had a subscription.
  const hasSub = await prisma.gymSubscription.count({ where: { gymId: gym.id } });
  if (!hasSub) {
    const trial = await prisma.subscriptionPlan.findUnique({ where: { code: 'TRIAL' } });
    if (trial) await prisma.gymSubscription.create({ data: { gymId: gym.id, planId: trial.id, status: 'TRIALING', endDate: addDays(new Date(), trial.trialDays || 14) } });
  }
  await notify(gym.ownerId, { type: 'GYM_APPROVED', gymId: gym.id, title: 'Your gym is approved 🎉', body: `${gym.name} is live on FITCORE. Your free trial has started – choose a plan any time.`, link: '/admin/dashboard', channels: ['EMAIL'] });
  res.json(gym);
}));
r.post('/gyms/:id/reject', validate({ body: z.object({ reason: z.string().min(3) }) }), ah(async (req, res) => {
  const gym = await setGymStatus(req, 'REJECTED', { rejectionReason: req.body.reason });
  await notify(gym.ownerId, { type: 'GYM_REJECTED', title: 'Gym verification needs changes', body: req.body.reason, link: '/admin/onboarding', channels: ['EMAIL'] });
  res.json(gym);
}));
r.post('/gyms/:id/suspend', ah(async (req, res) => {
  const gym = await setGymStatus(req, 'SUSPENDED');
  await notify(gym.ownerId, { type: 'GYM_SUSPENDED', gymId: gym.id, title: 'Gym suspended', body: `${gym.name} has been suspended. Contact FITCORE support.`, channels: ['EMAIL'] });
  res.json(gym);
}));
r.post('/gyms/:id/activate', ah(async (req, res) => res.json(await setGymStatus(req, 'APPROVED'))));

r.put('/gyms/:id/subscription', validate({ body: z.object({ planId: z.string(), billingCycle: z.enum(['MONTHLY', 'YEARLY']), status: z.enum(['TRIALING', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED']), endDate: z.coerce.date() }) }), ah(async (req, res) => {
  const current = await prisma.gymSubscription.findFirst({ where: { gymId: req.params.id }, orderBy: { endDate: 'desc' } });
  const sub = current
    ? await prisma.gymSubscription.update({ where: { id: current.id }, data: req.body })
    : await prisma.gymSubscription.create({ data: { ...req.body, gymId: req.params.id } });
  await audit(req, 'gym.subscription.update', { entity: 'GymSubscription', entityId: sub.id, gymId: req.params.id, meta: req.body });
  res.json(sub);
}));

// ───────── Users ─────────
r.get('/users', ah(async (req, res) => {
  const p = pagination(req.query);
  const where = {
    deletedAt: null,
    ...(req.query.role ? { role: req.query.role } : {}),
    ...(req.query.status ? { status: req.query.status } : {}),
    ...(req.query.q ? { OR: [{ name: { contains: req.query.q, mode: 'insensitive' } }, { email: { contains: req.query.q, mode: 'insensitive' } }] } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.user.findMany({ where, skip: p.skip, take: p.take, orderBy: { createdAt: 'desc' }, include: { gym: { select: { name: true } } } }),
    prisma.user.count({ where }),
  ]);
  res.json(paged(items.map(publicUser), total, p));
}));

r.patch('/users/:id/status', validate({ body: z.object({ status: z.enum(['ACTIVE', 'BLOCKED']) }) }), ah(async (req, res) => {
  if (req.params.id === req.user.id) throw badRequest('You cannot change your own status');
  const u = await prisma.user.update({ where: { id: req.params.id }, data: { status: req.body.status } });
  if (req.body.status === 'BLOCKED') await prisma.refreshToken.updateMany({ where: { userId: u.id, revokedAt: null }, data: { revokedAt: new Date(), expiresAt: new Date() } });
  await audit(req, `user.${req.body.status === 'BLOCKED' ? 'block' : 'activate'}`, { entity: 'User', entityId: u.id, gymId: u.gymId });
  res.json(publicUser(u));
}));

r.patch('/users/:id/role', validate({ body: z.object({ role: z.enum(['SUPER_ADMIN', 'GYM_ADMIN', 'TRAINER', 'MEMBER']) }) }), ah(async (req, res) => {
  if (req.params.id === req.user.id) throw badRequest('You cannot change your own role');
  const u = await prisma.user.update({ where: { id: req.params.id }, data: { role: req.body.role } });
  await prisma.refreshToken.updateMany({ where: { userId: u.id, revokedAt: null }, data: { revokedAt: new Date(), expiresAt: new Date() } });
  await audit(req, 'user.role_change', { entity: 'User', entityId: u.id, meta: req.body });
  res.json(publicUser(u));
}));

r.post('/users/:id/reset-access', ah(async (req, res) => {
  const token = crypto.randomBytes(32).toString('hex');
  const u = await prisma.user.update({ where: { id: req.params.id }, data: { resetToken: token, resetTokenExp: new Date(Date.now() + 24 * 3600e3) } });
  await prisma.refreshToken.updateMany({ where: { userId: u.id, revokedAt: null }, data: { revokedAt: new Date(), expiresAt: new Date() } });
  const url = `${env.clientUrls[0]}/reset-password?token=${token}`;
  await notify(u.id, { type: 'SECURITY', title: 'Your access was reset', body: `An administrator reset your access. Set a new password: ${url}`, channels: ['EMAIL'] });
  await audit(req, 'user.reset_access', { entity: 'User', entityId: u.id });
  res.json({ ok: true, resetUrl: url });
}));

r.get('/users/:id/history', ah(async (req, res) => {
  const logs = await prisma.auditLog.findMany({ where: { OR: [{ actorId: req.params.id }, { entityId: req.params.id }] }, orderBy: { createdAt: 'desc' }, take: 100 });
  res.json(logs);
}));

r.get('/trainers', ah(async (req, res) => {
  const p = pagination(req.query);
  const where = { deletedAt: null, ...(req.query.status ? { status: req.query.status } : {}), ...(req.query.q ? { user: { name: { contains: req.query.q, mode: 'insensitive' } } } : {}) };
  const [items, total] = await Promise.all([
    prisma.trainerProfile.findMany({ where, skip: p.skip, take: p.take, orderBy: { rating: 'desc' }, include: { user: { select: { name: true, email: true, status: true, avatarUrl: true } }, gym: { select: { name: true } }, specializations: { select: { name: true } }, _count: { select: { members: true, classes: true } } } }),
    prisma.trainerProfile.count({ where }),
  ]);
  res.json(paged(items, total, p));
}));

// ───────── SaaS plans & subscriptions ─────────
r.get('/plans', ah(async (_req, res) => res.json(await prisma.subscriptionPlan.findMany({ orderBy: { sortOrder: 'asc' }, include: { _count: { select: { subscriptions: true } } } }))));
const planBody = z.object({ code: z.string().min(2).toUpperCase(), name: z.string().min(2), description: z.string().optional(), monthlyPrice: z.number().int().min(0), yearlyPrice: z.number().int().min(0), trialDays: z.number().int().min(0).default(0), maxMembers: z.number().int().nullable().optional(), maxTrainers: z.number().int().nullable().optional(), maxBranches: z.number().int().nullable().optional(), features: z.array(z.string()).default([]), isActive: z.boolean().default(true), sortOrder: z.number().int().default(0) });
r.post('/plans', validate({ body: planBody }), ah(async (req, res) => {
  const plan = await prisma.subscriptionPlan.create({ data: req.body });
  await audit(req, 'plan.create', { entity: 'SubscriptionPlan', entityId: plan.id });
  res.status(201).json(plan);
}));
r.patch('/plans/:id', validate({ body: planBody.partial() }), ah(async (req, res) => {
  const plan = await prisma.subscriptionPlan.update({ where: { id: req.params.id }, data: req.body });
  await audit(req, 'plan.update', { entity: 'SubscriptionPlan', entityId: plan.id, meta: req.body });
  res.json(plan);
}));

r.get('/subscriptions', ah(async (req, res) => {
  const p = pagination(req.query);
  const where = { ...(req.query.status ? { status: req.query.status } : {}), ...(req.query.expiring ? { endDate: { gte: new Date(), lte: addDays(new Date(), 14) }, status: { in: ['ACTIVE', 'TRIALING'] } } : {}) };
  const [items, total] = await Promise.all([
    prisma.gymSubscription.findMany({ where, skip: p.skip, take: p.take, orderBy: { endDate: 'asc' }, include: { plan: true, gym: { select: { id: true, name: true, city: true } } } }),
    prisma.gymSubscription.count({ where }),
  ]);
  res.json(paged(items, total, p));
}));

// ───────── Financials (SaaS ledger only) ─────────
r.get('/payments', ah(async (req, res) => {
  const p = pagination(req.query);
  const where = { kind: 'SAAS', ...(req.query.status ? { status: req.query.status } : {}), ...(req.query.q ? { gym: { name: { contains: req.query.q, mode: 'insensitive' } } } : {}) };
  const [items, total, sums, refunds] = await Promise.all([
    prisma.payment.findMany({ where, skip: p.skip, take: p.take, orderBy: { createdAt: 'desc' }, include: { gym: { select: { name: true } }, invoice: { select: { id: true, number: true } }, refunds: true } }),
    prisma.payment.count({ where }),
    prisma.payment.groupBy({ by: ['status'], where: { kind: 'SAAS' }, _sum: { amount: true }, _count: true }),
    prisma.refund.aggregate({ where: { payment: { kind: 'SAAS' } }, _sum: { amount: true } }),
  ]);
  const thisMonth = await prisma.payment.aggregate({ where: { kind: 'SAAS', status: 'PAID', paidAt: { gte: startOfMonth() } }, _sum: { amount: true } });
  res.json({ ...paged(items, total, p), summary: { byStatus: sums, refunded: refunds._sum.amount || 0, thisMonth: thisMonth._sum.amount || 0 } });
}));

r.post('/payments/:id/refund', validate({ body: z.object({ amount: z.number().int().positive().optional(), reason: z.string().min(3) }) }), ah(async (req, res) => {
  const p = await prisma.payment.findFirst({ where: { id: req.params.id, kind: 'SAAS' } });
  if (!p) throw notFound('SaaS payment not found');
  const refund = await refundPayment(p.id, req.body);
  await audit(req, 'payment.refund', { entity: 'Payment', entityId: p.id, gymId: p.gymId, meta: req.body });
  res.json(refund);
}));

// Commission: FITCORE's configured % on gym membership volume (reporting only – the two ledgers stay separate).
r.get('/commission', ah(async (_req, res) => {
  const setting = await prisma.platformSetting.findUnique({ where: { key: 'commission' } });
  const pct = setting?.value?.percent ?? 0;
  const rows = await prisma.payment.groupBy({ by: ['gymId'], where: { kind: 'MEMBERSHIP', status: 'PAID', paidAt: { gte: startOfMonth() } }, _sum: { amount: true } });
  const gyms = await prisma.gym.findMany({ where: { id: { in: rows.map((x) => x.gymId) } }, select: { id: true, name: true } });
  res.json({ percent: pct, gyms: rows.map((x) => ({ gym: gyms.find((g) => g.id === x.gymId)?.name, volume: x._sum.amount || 0, commission: Math.round(((x._sum.amount || 0) * pct) / 100) })) });
}));

r.get('/reports/revenue.csv', ah(async (_req, res) => {
  const rows = await prisma.payment.findMany({ where: { kind: 'SAAS' }, orderBy: { createdAt: 'desc' }, include: { gym: { select: { name: true } }, invoice: { select: { number: true } } } });
  res.header('Content-Type', 'text/csv').attachment('fitcore-saas-revenue.csv').send(toCsv(rows.map((p) => ({ date: p.paidAt || p.createdAt, gym: p.gym.name, invoice: p.invoice?.number || '', amountINR: p.amount / 100, status: p.status, method: p.method || '', demo: p.isDemo }))));
}));

// ───────── Analytics ─────────
r.get('/analytics', ah(async (_req, res) => {
  const since = new Date(new Date().getFullYear(), new Date().getMonth() - 11, 1);
  const [gyms, payments, cancelled, users, logins, bookings, attendance] = await Promise.all([
    prisma.gym.findMany({ where: { deletedAt: null }, select: { createdAt: true, status: true } }),
    prisma.payment.findMany({ where: { status: 'PAID', paidAt: { gte: since } }, select: { amount: true, paidAt: true, kind: true } }),
    prisma.gymSubscription.findMany({ where: { cancelledAt: { gte: since } }, select: { cancelledAt: true } }),
    prisma.user.findMany({ where: { createdAt: { gte: since }, deletedAt: null }, select: { createdAt: true, role: true } }),
    prisma.user.count({ where: { lastLoginAt: { gte: addDays(new Date(), -30) } } }),
    prisma.classBooking.findMany({ where: { createdAt: { gte: addDays(new Date(), -90) } }, select: { schedule: { select: { class: { select: { category: true } } } } } }),
    prisma.attendance.findMany({ where: { checkInAt: { gte: since } }, select: { checkInAt: true } }),
  ]);
  const keys = lastMonths(12);
  const catCounts = bookings.reduce((a, b) => { const c = b.schedule.class.category; a[c] = (a[c] || 0) + 1; return a; }, {});
  const statusCounts = gyms.reduce((a, g) => { a[g.status] = (a[g.status] || 0) + 1; return a; }, {});
  res.json({
    gymRegistrations: bucketByMonth(gyms, 'createdAt', { keys }),
    saasRevenue: bucketByMonth(payments.filter((p) => p.kind === 'SAAS'), 'paidAt', { keys, valueFn: (p) => p.amount }),
    membershipGmv: bucketByMonth(payments.filter((p) => p.kind === 'MEMBERSHIP'), 'paidAt', { keys, valueFn: (p) => p.amount }),
    cancellations: bucketByMonth(cancelled, 'cancelledAt', { keys }),
    userSignups: bucketByMonth(users, 'createdAt', { keys }),
    attendance: bucketByMonth(attendance, 'checkInAt', { keys }),
    gymStatus: Object.entries(statusCounts).map(([name, value]) => ({ name, value })),
    activeVsInactive: [{ name: 'Active', value: statusCounts.APPROVED || 0 }, { name: 'Inactive', value: gyms.length - (statusCounts.APPROVED || 0) }],
    popularCategories: Object.entries(catCounts).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8),
    engagement: { activeUsers30d: logins },
  });
}));

// ───────── Platform configuration ─────────
r.get('/settings/:key', ah(async (req, res) => res.json((await prisma.platformSetting.findUnique({ where: { key: req.params.key } }))?.value || {})));
r.put('/settings/:key', validate({ params: z.object({ key: z.enum(['general', 'website', 'commission', 'features']) }), body: z.record(z.any()) }), ah(async (req, res) => {
  const s = await prisma.platformSetting.upsert({ where: { key: req.params.key }, update: { value: req.body }, create: { key: req.params.key, value: req.body } });
  await audit(req, 'settings.update', { entity: 'PlatformSetting', entityId: req.params.key });
  res.json(s.value);
}));

r.get('/specializations', ah(async (_req, res) => res.json(await prisma.trainerSpecialization.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { trainers: true } } } }))));
r.post('/specializations', validate({ body: z.object({ name: z.string().min(2), icon: z.string().optional() }) }), ah(async (req, res) => res.status(201).json(await prisma.trainerSpecialization.create({ data: { ...req.body, slug: slugify(req.body.name) } }))));
r.delete('/specializations/:id', ah(async (req, res) => { await prisma.trainerSpecialization.delete({ where: { id: req.params.id } }); res.json({ ok: true }); }));

r.get('/exercise-categories', ah(async (_req, res) => res.json(await prisma.exerciseCategory.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { exercises: true } } } }))));
r.post('/exercise-categories', validate({ body: z.object({ name: z.string().min(2) }) }), ah(async (req, res) => res.status(201).json(await prisma.exerciseCategory.create({ data: { name: req.body.name, slug: slugify(req.body.name) } }))));

// Global (platform-wide) exercise library – gymId is always null here.
const exBody = z.object({ name: z.string().min(2), categoryId: z.string(), targetMuscle: z.string().min(2), secondaryMuscles: z.array(z.string()).default([]), equipment: z.array(z.string()).default([]), difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']), instructions: z.string().min(5), commonMistakes: z.string().optional().nullable(), safetyTips: z.string().optional().nullable(), imageUrl: z.string().url().optional().nullable().or(z.literal('')), videoUrl: z.string().url().optional().nullable().or(z.literal('')) });
r.get('/exercises', ah(async (_req, res) => res.json(await prisma.exercise.findMany({ where: { gymId: null, deletedAt: null }, orderBy: { name: 'asc' }, include: { category: { select: { name: true } } } }))));
r.post('/exercises', validate({ body: exBody }), ah(async (req, res) => res.status(201).json(await prisma.exercise.create({ data: { ...req.body, createdById: req.user.id } }))));
r.put('/exercises/:id', validate({ body: exBody.partial() }), ah(async (req, res) => {
  const e = await prisma.exercise.findFirst({ where: { id: req.params.id, gymId: null } });
  if (!e) throw notFound('Exercise not found');
  res.json(await prisma.exercise.update({ where: { id: e.id }, data: req.body }));
}));
r.delete('/exercises/:id', ah(async (req, res) => {
  const e = await prisma.exercise.findFirst({ where: { id: req.params.id, gymId: null } });
  if (!e) throw notFound('Exercise not found');
  await prisma.exercise.update({ where: { id: e.id }, data: { deletedAt: new Date() } });
  res.json({ ok: true });
}));

r.get('/templates', ah(async (_req, res) => res.json(await prisma.notificationTemplate.findMany({ orderBy: { key: 'asc' } }))));
r.put('/templates/:key', validate({ body: z.object({ channel: z.enum(['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP']), subject: z.string().optional(), body: z.string().min(3), isActive: z.boolean().default(true) }) }), ah(async (req, res) => {
  const t = await prisma.notificationTemplate.upsert({ where: { key: req.params.key }, update: req.body, create: { key: req.params.key, ...req.body } });
  await audit(req, 'template.update', { entity: 'NotificationTemplate', entityId: t.id });
  res.json(t);
}));

r.get('/roles', ah(async (_req, res) => res.json(await prisma.role.findMany({ include: { permissions: { include: { permission: true } } } }))));
r.put('/roles/:name/permissions', validate({ body: z.object({ keys: z.array(z.string()) }) }), ah(async (req, res) => {
  const role = await prisma.role.findUnique({ where: { name: req.params.name } });
  if (!role) throw notFound('Role not found');
  const perms = await prisma.permission.findMany({ where: { key: { in: req.body.keys } } });
  await prisma.$transaction([prisma.rolePermission.deleteMany({ where: { roleId: role.id } }), prisma.rolePermission.createMany({ data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })) })]);
  clearPermissionCache();
  await audit(req, 'role.permissions.update', { entity: 'Role', entityId: role.id, meta: req.body });
  res.json({ ok: true });
}));

r.get('/contact-messages', ah(async (_req, res) => res.json(await prisma.contactMessage.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }))));
r.patch('/contact-messages/:id', ah(async (req, res) => res.json(await prisma.contactMessage.update({ where: { id: req.params.id }, data: { handled: true } }))));

r.post('/announcements', validate({ body: z.object({ title: z.string().min(3), body: z.string().min(3), audience: z.enum(['ALL', 'GYM_ADMINS', 'TRAINERS', 'MEMBERS']) }) }), ah(async (req, res) => {
  const a = await prisma.announcement.create({ data: { ...req.body, authorId: req.user.id } });
  const roleFilter = { ALL: undefined, GYM_ADMINS: 'GYM_ADMIN', TRAINERS: 'TRAINER', MEMBERS: 'MEMBER' }[req.body.audience];
  const users = await prisma.user.findMany({ where: { deletedAt: null, status: 'ACTIVE', ...(roleFilter ? { role: roleFilter } : { role: { not: 'SUPER_ADMIN' } }) }, select: { id: true } });
  await notifyMany(users.map((u) => u.id), { type: 'ANNOUNCEMENT', title: req.body.title, body: req.body.body });
  await audit(req, 'announcement.create', { entity: 'Announcement', entityId: a.id });
  res.status(201).json({ ...a, recipients: users.length });
}));

// ───────── Audit logs ─────────
r.get('/audit-logs', ah(async (req, res) => {
  const p = pagination(req.query, { defaultSize: 30 });
  const where = { ...(req.query.action ? { action: { contains: req.query.action } } : {}), ...(req.query.gymId ? { gymId: req.query.gymId } : {}), ...(req.query.actorId ? { actorId: req.query.actorId } : {}) };
  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({ where, skip: p.skip, take: p.take, orderBy: { createdAt: 'desc' }, include: { actor: { select: { name: true, email: true, role: true } } } }),
    prisma.auditLog.count({ where }),
  ]);
  res.json(paged(items, total, p));
}));

r.post('/automation/run', ah(async (req, res) => {
  const result = await runAllJobs();
  await audit(req, 'automation.run', { meta: result });
  res.json(result);
}));

export default r;
