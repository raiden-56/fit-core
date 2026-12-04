import { Router } from 'express';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { prisma } from '../lib/prisma.js';
import { ah, badRequest, conflict, forbidden, notFound, HttpError } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { authenticate, authorize, requireActiveGym, requireGym } from '../middleware/auth.js';
import { pagination, paged, addDays, slugify, startOfDay, endOfDay, startOfMonth, toCsv, publicUser } from '../lib/utils.js';
import { bucketByMonth, bucketByDay } from '../lib/series.js';
import { findOwned } from '../lib/tenant.js';
import { audit } from '../services/audit.js';
import { notify, notifyMany } from '../services/notify.js';
import { sendEmail } from '../services/channels.js';
import { createCheckout, fulfillPayment, paymentMode } from '../services/payments.js';
import { env, integrations } from '../config/env.js';
import ops from './adminOps.js';

const r = Router();
r.use(authenticate, authorize('GYM_ADMIN'));

// ───────── Onboarding (works before approval / without a subscription) ─────────

r.get('/onboarding', ah(async (req, res) => {
  const gym = req.gymId ? await prisma.gym.findUnique({ where: { id: req.gymId }, include: { subscriptions: { orderBy: { endDate: 'desc' }, take: 1, include: { plan: true } }, branches: true } }) : null;
  const sub = gym?.subscriptions[0];
  const subActive = sub && ['ACTIVE', 'TRIALING'].includes(sub.status) && sub.endDate >= new Date();
  const step = !gym ? 'CREATE_GYM' : ['DRAFT', 'REJECTED'].includes(gym.status) ? 'SUBMIT' : gym.status === 'PENDING' ? 'AWAITING_APPROVAL' : gym.status === 'SUSPENDED' ? 'SUSPENDED' : !subActive ? 'CHOOSE_PLAN' : 'DONE';
  res.json({ gym, step });
}));

const optUrl = z.string().url().optional().nullable().or(z.literal(''));
const gymProfile = z.object({
  name: z.string().trim().min(2).max(80),
  tagline: z.string().max(120).optional().nullable(),
  description: z.string().max(3000).optional().nullable(),
  logoUrl: optUrl,
  coverUrl: optUrl,
  email: z.string().email().optional().nullable().or(z.literal('')),
  phone: z.string().max(15).optional().nullable(),
  address: z.string().max(200).optional().nullable(),
  city: z.string().max(60).optional().nullable(),
  state: z.string().max(60).optional().nullable(),
  pincode: z.string().max(10).optional().nullable(),
  latitude: z.number().optional().nullable(),
  longitude: z.number().optional().nullable(),
  openingTime: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  closingTime: z.string().regex(/^\d{2}:\d{2}$/).optional().nullable(),
  facilities: z.array(z.string()).optional(),
  photos: z.array(z.string().url()).optional(),
  videos: z.array(z.string().url()).optional(),
  categories: z.array(z.string()).optional(),
  socialLinks: z.record(z.string()).optional(),
  gstNumber: z.string().max(20).optional().nullable(),
});

r.post('/gym', validate({ body: gymProfile }), ah(async (req, res) => {
  if (req.gymId) throw conflict('You already have a gym. Edit it from settings.');
  let slug = slugify(req.body.name);
  if (await prisma.gym.findUnique({ where: { slug } })) slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
  const gym = await prisma.gym.create({
    data: { ...req.body, slug, ownerId: req.user.id, status: 'DRAFT', branches: { create: { name: 'Main branch', address: req.body.address, city: req.body.city, phone: req.body.phone, isMain: true } } },
  });
  await prisma.user.update({ where: { id: req.user.id }, data: { gymId: gym.id } });
  await audit({ ...req, gymId: gym.id }, 'gym.create', { entity: 'Gym', entityId: gym.id, gymId: gym.id });
  res.status(201).json(gym);
}));

r.post('/gym/submit', requireGym, ah(async (req, res) => {
  const gym = await prisma.gym.findUnique({ where: { id: req.gymId } });
  if (!['DRAFT', 'REJECTED'].includes(gym.status)) throw badRequest('Gym is not in a submittable state');
  if (!gym.address || !gym.city || !gym.phone) throw badRequest('Add address, city and phone before submitting for verification');
  const updated = await prisma.gym.update({ where: { id: gym.id }, data: { status: 'PENDING' } });
  const admins = await prisma.user.findMany({ where: { role: 'SUPER_ADMIN' }, select: { id: true } });
  await notifyMany(admins.map((a) => a.id), { type: 'GYM_VERIFICATION', title: 'New gym awaiting verification', body: `${gym.name} (${gym.city}) submitted their profile.`, link: '/super-admin/gyms' });
  await audit(req, 'gym.submit', { entity: 'Gym', entityId: gym.id });
  res.json(updated);
}));

// Gym profile – editable before and after approval
r.get('/gym', requireGym, ah(async (req, res) => res.json(await prisma.gym.findUnique({ where: { id: req.gymId }, include: { branches: { where: { deletedAt: null } } } }))));
r.put('/gym', requireGym, validate({ body: gymProfile.partial() }), ah(async (req, res) => {
  const gym = await prisma.gym.update({ where: { id: req.gymId }, data: req.body });
  await audit(req, 'gym.profile.update', { entity: 'Gym', entityId: gym.id });
  res.json(gym);
}));

// ───────── SaaS billing (FITCORE ledger) ─────────
r.get('/billing', requireGym, ah(async (req, res) => {
  const [subscription, plans, payments, members, trainers, branches] = await Promise.all([
    prisma.gymSubscription.findFirst({ where: { gymId: req.gymId }, orderBy: { endDate: 'desc' }, include: { plan: true } }),
    prisma.subscriptionPlan.findMany({ where: { isActive: true, code: { not: 'TRIAL' } }, orderBy: { sortOrder: 'asc' } }),
    prisma.payment.findMany({ where: { gymId: req.gymId, kind: 'SAAS' }, orderBy: { createdAt: 'desc' }, include: { invoice: { select: { id: true, number: true } } } }),
    prisma.memberProfile.count({ where: { gymId: req.gymId, deletedAt: null } }),
    prisma.trainerProfile.count({ where: { gymId: req.gymId, deletedAt: null, status: { not: 'INACTIVE' } } }),
    prisma.gymBranch.count({ where: { gymId: req.gymId, deletedAt: null } }),
  ]);
  res.json({ subscription, plans, payments, usage: { members, trainers, branches }, paymentMode: paymentMode() });
}));

r.post('/billing/checkout', requireGym, validate({ body: z.object({ planId: z.string(), billingCycle: z.enum(['MONTHLY', 'YEARLY']) }) }), ah(async (req, res) => {
  const gym = await prisma.gym.findUnique({ where: { id: req.gymId } });
  if (gym.status !== 'APPROVED') throw forbidden('Your gym must be approved before choosing a plan');
  const plan = await prisma.subscriptionPlan.findFirst({ where: { id: req.body.planId, isActive: true } });
  if (!plan || plan.code === 'TRIAL') throw notFound('Plan not found');
  const amount = req.body.billingCycle === 'YEARLY' ? plan.yearlyPrice : plan.monthlyPrice;
  const checkout = await createCheckout({
    kind: 'SAAS', purpose: 'SAAS_SUBSCRIPTION', gymId: req.gymId, user: req.user, amount,
    description: `FITCORE ${plan.name} (${req.body.billingCycle.toLowerCase()})`, meta: { planId: plan.id, billingCycle: req.body.billingCycle },
  });
  res.json(checkout);
}));

r.post('/billing/auto-renew', requireGym, validate({ body: z.object({ autoRenew: z.boolean() }) }), ah(async (req, res) => {
  const sub = await prisma.gymSubscription.findFirst({ where: { gymId: req.gymId }, orderBy: { endDate: 'desc' } });
  if (!sub) throw notFound('No subscription');
  res.json(await prisma.gymSubscription.update({ where: { id: sub.id }, data: { autoRenew: req.body.autoRenew } }));
}));

// ───────── Everything below needs an approved gym with an active plan ─────────
r.use(requireGym, requireActiveGym());

export const planLimit = async (req, key, countFn, label) => {
  const max = req.gymPlan[key];
  if (max != null && (await countFn()) >= max) throw new HttpError(402, `Your ${req.gymPlan.name} plan allows up to ${max} ${label}. Upgrade to add more.`, 'PLAN_LIMIT');
};

r.get('/dashboard', ah(async (req, res) => {
  const gymId = req.gymId;
  const now = new Date();
  const since = new Date(now.getFullYear(), now.getMonth() - 11, 1);
  const [members, activeSubs, expiredSubs, trainers, todayAttendance, todayClasses, upcomingSessions, monthRevenue, pendingPayments, renewalsDue, newMembers, payments, attendance14, recentMembers, plansBreakdown, pendingTrainers] = await Promise.all([
    prisma.memberProfile.count({ where: { gymId, deletedAt: null } }),
    prisma.memberSubscription.count({ where: { gymId, status: 'ACTIVE', endDate: { gte: now } } }),
    prisma.memberSubscription.count({ where: { gymId, OR: [{ status: 'EXPIRED' }, { status: 'ACTIVE', endDate: { lt: now } }] } }),
    prisma.trainerProfile.count({ where: { gymId, status: 'ACTIVE', deletedAt: null } }),
    prisma.attendance.count({ where: { gymId, checkInAt: { gte: startOfDay(), lte: endOfDay() } } }),
    prisma.classSchedule.findMany({ where: { gymId, status: 'SCHEDULED', startsAt: { gte: startOfDay(), lte: endOfDay() } }, orderBy: { startsAt: 'asc' }, include: { class: { select: { name: true, category: true, trainer: { select: { user: { select: { name: true } } } } } } } }),
    prisma.personalTrainingSession.findMany({ where: { gymId, status: 'ACCEPTED', startsAt: { gte: now } }, orderBy: { startsAt: 'asc' }, take: 5, include: { member: { select: { user: { select: { name: true } } } }, trainer: { select: { user: { select: { name: true } } } } } }),
    prisma.payment.aggregate({ where: { gymId, kind: 'MEMBERSHIP', status: 'PAID', paidAt: { gte: startOfMonth() } }, _sum: { amount: true } }),
    prisma.memberSubscription.aggregate({ where: { gymId, status: 'PENDING' }, _sum: { amount: true }, _count: true }),
    prisma.memberSubscription.count({ where: { gymId, status: 'ACTIVE', endDate: { gte: now, lte: addDays(now, 7) } } }),
    prisma.memberProfile.count({ where: { gymId, joinedAt: { gte: startOfMonth() } } }),
    prisma.payment.findMany({ where: { gymId, kind: 'MEMBERSHIP', status: 'PAID', paidAt: { gte: since } }, select: { amount: true, paidAt: true } }),
    prisma.attendance.findMany({ where: { gymId, checkInAt: { gte: addDays(startOfDay(), -13) } }, select: { checkInAt: true } }),
    prisma.memberProfile.findMany({ where: { gymId, deletedAt: null }, orderBy: { joinedAt: 'desc' }, take: 5, include: { user: { select: { name: true, email: true, avatarUrl: true } } } }),
    prisma.memberSubscription.groupBy({ by: ['planId'], where: { gymId, status: 'ACTIVE', endDate: { gte: now } }, _count: true }),
    prisma.trainerProfile.count({ where: { gymId, status: 'PENDING_APPROVAL' } }),
  ]);
  const plans = await prisma.membershipPlan.findMany({ where: { id: { in: plansBreakdown.map((p) => p.planId) } }, select: { id: true, name: true } });
  res.json({
    stats: {
      members, activeMemberships: activeSubs, expiredMemberships: expiredSubs, trainers, todayAttendance, todayClasses: todayClasses.length,
      monthRevenue: monthRevenue._sum.amount || 0, pendingPayments: pendingPayments._sum.amount || 0, pendingCount: pendingPayments._count, renewalsDue, newMembers, pendingTrainers,
    },
    revenueSeries: bucketByMonth(payments, 'paidAt', { valueFn: (p) => p.amount }),
    attendanceSeries: bucketByDay(attendance14, 'checkInAt', 14),
    planMix: plansBreakdown.map((p) => ({ name: plans.find((x) => x.id === p.planId)?.name || 'Plan', value: p._count })),
    todayClasses, upcomingSessions, recentMembers,
    plan: { name: req.gymPlan.name, features: req.gymPlan.features },
  });
}));

// ───────── Branches ─────────
const branchBody = z.object({ name: z.string().min(2), address: z.string().optional().nullable(), city: z.string().optional().nullable(), phone: z.string().optional().nullable(), latitude: z.number().optional().nullable(), longitude: z.number().optional().nullable(), isMain: z.boolean().optional() });
r.get('/branches', ah(async (req, res) => res.json(await prisma.gymBranch.findMany({ where: { gymId: req.gymId, deletedAt: null }, orderBy: [{ isMain: 'desc' }, { name: 'asc' }], include: { _count: { select: { members: true, trainers: true, classes: true } } } }))));
r.post('/branches', validate({ body: branchBody }), ah(async (req, res) => {
  await planLimit(req, 'maxBranches', () => prisma.gymBranch.count({ where: { gymId: req.gymId, deletedAt: null } }), 'branches');
  const b = await prisma.gymBranch.create({ data: { ...req.body, gymId: req.gymId } });
  await audit(req, 'branch.create', { entity: 'GymBranch', entityId: b.id });
  res.status(201).json(b);
}));
r.put('/branches/:id', validate({ body: branchBody.partial() }), ah(async (req, res) => {
  await findOwned('gymBranch', req.params.id, req.gymId);
  res.json(await prisma.gymBranch.update({ where: { id: req.params.id }, data: req.body }));
}));
r.delete('/branches/:id', ah(async (req, res) => {
  const b = await findOwned('gymBranch', req.params.id, req.gymId);
  if (b.isMain) throw badRequest('The main branch cannot be removed');
  await prisma.gymBranch.update({ where: { id: b.id }, data: { deletedAt: new Date() } });
  res.json({ ok: true });
}));

// ───────── Trainers ─────────
r.get('/trainers', ah(async (req, res) => {
  const where = { gymId: req.gymId, deletedAt: null, ...(req.query.status ? { status: req.query.status } : {}), ...(req.query.q ? { user: { name: { contains: req.query.q, mode: 'insensitive' } } } : {}) };
  res.json(await prisma.trainerProfile.findMany({
    where, orderBy: { createdAt: 'desc' },
    include: { user: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true } }, branch: { select: { id: true, name: true } }, specializations: true, _count: { select: { members: true, classes: { where: { isActive: true, deletedAt: null } } } } },
  }));
}));

r.post('/trainers/invite', validate({ body: z.object({ name: z.string().trim().min(2), email: z.string().trim().toLowerCase().email(), phone: z.string().optional(), branchId: z.string().optional().nullable(), specializationIds: z.array(z.string()).default([]), monthlySalary: z.number().int().min(0).default(0), commissionPct: z.number().min(0).max(100).default(0), sessionFee: z.number().int().min(0).default(0) }) }), ah(async (req, res) => {
  await planLimit(req, 'maxTrainers', () => prisma.trainerProfile.count({ where: { gymId: req.gymId, deletedAt: null, status: { not: 'INACTIVE' } } }), 'trainers');
  if (await prisma.user.findUnique({ where: { email: req.body.email } })) throw conflict('A user with this email already exists');
  if (req.body.branchId) await findOwned('gymBranch', req.body.branchId, req.gymId);
  const inviteToken = crypto.randomBytes(24).toString('hex');
  const user = await prisma.user.create({
    data: {
      name: req.body.name, email: req.body.email, phone: req.body.phone, role: 'TRAINER', status: 'PENDING', gymId: req.gymId,
      passwordHash: await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10),
      trainerProfile: { create: { gymId: req.gymId, branchId: req.body.branchId || null, inviteToken, status: 'INVITED', monthlySalary: req.body.monthlySalary, commissionPct: req.body.commissionPct, sessionFee: req.body.sessionFee, specializations: { connect: req.body.specializationIds.map((id) => ({ id })) } } },
    },
  });
  const url = `${env.clientUrls[0]}/accept-invite?token=${inviteToken}`;
  const gym = await prisma.gym.findUnique({ where: { id: req.gymId }, select: { name: true } });
  await sendEmail({ to: user.email, subject: `You're invited to coach at ${gym.name} on FITCORE`, text: `Hi ${user.name},\n\n${gym.name} invited you to join as a trainer. Set up your account here:\n${url}` });
  await audit(req, 'trainer.invite', { entity: 'User', entityId: user.id });
  res.status(201).json({ ok: true, inviteUrl: !env.isProd ? url : undefined, emailSent: integrations.email });
}));

r.get('/trainers/:id', ah(async (req, res) => {
  const t = await findOwned('trainerProfile', req.params.id, req.gymId, {
    include: {
      user: { select: { name: true, email: true, phone: true, avatarUrl: true, createdAt: true } }, branch: true, specializations: true, availability: true,
      leaves: { orderBy: { startDate: 'desc' }, take: 10 },
      members: { where: { deletedAt: null }, include: { user: { select: { name: true, email: true } } } },
      classes: { where: { deletedAt: null }, include: { _count: { select: { schedules: true } } } },
      reviews: { orderBy: { createdAt: 'desc' }, take: 10, include: { author: { select: { name: true } } } },
      payouts: { orderBy: { period: 'desc' }, take: 6 },
    },
  });
  const [completedSessions, classesHeld, upcoming] = await Promise.all([
    prisma.personalTrainingSession.count({ where: { trainerId: t.id, status: 'COMPLETED' } }),
    prisma.classSchedule.count({ where: { class: { trainerId: t.id }, status: 'COMPLETED' } }),
    prisma.classSchedule.findMany({ where: { class: { trainerId: t.id }, status: 'SCHEDULED', startsAt: { gte: new Date() } }, orderBy: { startsAt: 'asc' }, take: 10, include: { class: { select: { name: true } } } }),
  ]);
  res.json({ ...t, performance: { completedSessions, classesHeld, members: t.members.length, rating: t.rating }, upcoming });
}));

r.patch('/trainers/:id', validate({ body: z.object({ branchId: z.string().nullable().optional(), specializationIds: z.array(z.string()).optional(), monthlySalary: z.number().int().min(0).optional(), commissionPct: z.number().min(0).max(100).optional(), sessionFee: z.number().int().min(0).optional(), headline: z.string().optional(), status: z.enum(['ACTIVE', 'INACTIVE']).optional() }) }), ah(async (req, res) => {
  await findOwned('trainerProfile', req.params.id, req.gymId);
  const { specializationIds, ...data } = req.body;
  if (data.branchId) await findOwned('gymBranch', data.branchId, req.gymId);
  const t = await prisma.trainerProfile.update({ where: { id: req.params.id }, data: { ...data, ...(specializationIds ? { specializations: { set: specializationIds.map((id) => ({ id })) } } : {}) } });
  await audit(req, 'trainer.update', { entity: 'TrainerProfile', entityId: t.id, meta: req.body });
  res.json(t);
}));

r.post('/trainers/:id/approve', ah(async (req, res) => {
  const t = await findOwned('trainerProfile', req.params.id, req.gymId);
  if (!['PENDING_APPROVAL', 'INACTIVE'].includes(t.status)) throw badRequest('Trainer is not awaiting approval');
  const updated = await prisma.trainerProfile.update({ where: { id: t.id }, data: { status: 'ACTIVE' } });
  await notify(t.userId, { type: 'TRAINER_APPROVED', gymId: req.gymId, title: 'You are approved! 🎉', body: 'You can now create classes, workout plans and coach members.', link: '/trainer/dashboard', channels: ['EMAIL'] });
  await audit(req, 'trainer.approve', { entity: 'TrainerProfile', entityId: t.id });
  res.json(updated);
}));

r.put('/trainers/:id/availability', validate({ body: z.object({ slots: z.array(z.object({ dayOfWeek: z.number().int().min(0).max(6), startTime: z.string().regex(/^\d{2}:\d{2}$/), endTime: z.string().regex(/^\d{2}:\d{2}$/) })) }) }), ah(async (req, res) => {
  const t = await findOwned('trainerProfile', req.params.id, req.gymId);
  await prisma.$transaction([prisma.trainerAvailability.deleteMany({ where: { trainerId: t.id } }), prisma.trainerAvailability.createMany({ data: req.body.slots.map((s) => ({ ...s, trainerId: t.id })) })]);
  res.json(await prisma.trainerAvailability.findMany({ where: { trainerId: t.id } }));
}));

r.get('/leaves', ah(async (req, res) => res.json(await prisma.trainerLeave.findMany({ where: { trainer: { gymId: req.gymId } }, orderBy: { startDate: 'desc' }, include: { trainer: { select: { user: { select: { name: true } } } } } }))));
r.patch('/leaves/:id', validate({ body: z.object({ status: z.enum(['APPROVED', 'REJECTED']) }) }), ah(async (req, res) => {
  const leave = await prisma.trainerLeave.findFirst({ where: { id: req.params.id, trainer: { gymId: req.gymId } }, include: { trainer: true } });
  if (!leave) throw notFound('Leave request not found');
  const updated = await prisma.trainerLeave.update({ where: { id: leave.id }, data: { status: req.body.status } });
  await notify(leave.trainer.userId, { type: 'LEAVE', gymId: req.gymId, title: `Leave ${req.body.status.toLowerCase()}`, body: `Your leave from ${leave.startDate.toDateString()} to ${leave.endDate.toDateString()} was ${req.body.status.toLowerCase()}.`, link: '/trainer/schedule' });
  res.json(updated);
}));

// ───────── Members ─────────
const memberStatusFilter = (status) => {
  const now = new Date();
  if (status === 'active') return { subscriptions: { some: { status: 'ACTIVE', endDate: { gte: now } } } };
  if (status === 'expiring') return { subscriptions: { some: { status: 'ACTIVE', endDate: { gte: now, lte: addDays(now, 7) } } } };
  if (status === 'frozen') return { subscriptions: { some: { status: 'FROZEN' } } };
  if (status === 'inactive') return { subscriptions: { none: { status: { in: ['ACTIVE', 'FROZEN'] }, endDate: { gte: now } } } };
  return {};
};

r.get('/members', ah(async (req, res) => {
  const p = pagination(req.query);
  const where = {
    gymId: req.gymId, deletedAt: null, ...memberStatusFilter(req.query.status),
    ...(req.query.trainerId ? { trainerId: req.query.trainerId } : {}),
    ...(req.query.branchId ? { branchId: req.query.branchId } : {}),
    ...(req.query.q ? { user: { OR: [{ name: { contains: req.query.q, mode: 'insensitive' } }, { email: { contains: req.query.q, mode: 'insensitive' } }, { phone: { contains: req.query.q } }] } } : {}),
  };
  const dir = req.query.order === 'asc' ? 'asc' : 'desc';
  const sortMap = { name: { user: { name: dir } }, joinedAt: { joinedAt: dir }, points: { points: dir } };
  const [items, total] = await Promise.all([
    prisma.memberProfile.findMany({
      where, skip: p.skip, take: p.take, orderBy: sortMap[req.query.sort] || { joinedAt: 'desc' },
      include: { user: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true, status: true } }, trainer: { select: { id: true, user: { select: { name: true } } } }, branch: { select: { name: true } }, subscriptions: { orderBy: { endDate: 'desc' }, take: 1, include: { plan: { select: { name: true } } } } },
    }),
    prisma.memberProfile.count({ where }),
  ]);
  res.json(paged(items, total, p));
}));

r.get('/members/export.csv', ah(async (req, res) => {
  const members = await prisma.memberProfile.findMany({ where: { gymId: req.gymId, deletedAt: null }, include: { user: true, trainer: { include: { user: true } }, subscriptions: { orderBy: { endDate: 'desc' }, take: 1, include: { plan: true } } } });
  await audit(req, 'members.export');
  res.header('Content-Type', 'text/csv').attachment('members.csv').send(toCsv(members.map((m) => ({
    name: m.user.name, email: m.user.email, phone: m.user.phone || '', joined: m.joinedAt, trainer: m.trainer?.user.name || '',
    plan: m.subscriptions[0]?.plan.name || '', status: m.subscriptions[0]?.status || 'NONE', expires: m.subscriptions[0]?.endDate || '', points: m.points,
  }))));
}));

async function assignPlan(req, memberId, planId, method) {
  const plan = await findOwned('membershipPlan', planId, req.gymId);
  const member = await findOwned('memberProfile', memberId, req.gymId);
  const sub = await prisma.memberSubscription.create({ data: { gymId: req.gymId, memberId, planId, status: 'PENDING', startDate: new Date(), endDate: addDays(new Date(), plan.durationDays), amount: plan.price } });
  // Front-desk payment recorded on the MEMBERSHIP ledger, then fulfilled exactly like an online one.
  const payment = await prisma.payment.create({ data: { kind: 'MEMBERSHIP', purpose: 'MEMBERSHIP', gymId: req.gymId, userId: member.userId, memberSubscriptionId: sub.id, amount: plan.price, provider: 'CASH', method: method.toLowerCase(), description: `${plan.name} membership` } });
  await fulfillPayment(payment.id, { method: method.toLowerCase() });
  return prisma.memberSubscription.findUnique({ where: { id: sub.id }, include: { plan: true } });
}

r.post('/members', validate({ body: z.object({ name: z.string().trim().min(2), email: z.string().trim().toLowerCase().email(), phone: z.string().optional(), gender: z.string().optional(), dateOfBirth: z.coerce.date().optional(), goal: z.string().optional(), branchId: z.string().optional().nullable(), trainerId: z.string().optional().nullable(), planId: z.string().optional().nullable(), paymentMethod: z.enum(['CASH', 'UPI_OFFLINE', 'CARD_OFFLINE']).optional() }) }), ah(async (req, res) => {
  await planLimit(req, 'maxMembers', () => prisma.memberProfile.count({ where: { gymId: req.gymId, deletedAt: null } }), 'members');
  const b = req.body;
  if (await prisma.user.findUnique({ where: { email: b.email } })) throw conflict('A user with this email already exists');
  if (b.trainerId) await findOwned('trainerProfile', b.trainerId, req.gymId);
  if (b.branchId) await findOwned('gymBranch', b.branchId, req.gymId);
  const token = crypto.randomBytes(32).toString('hex');
  const user = await prisma.user.create({
    data: {
      name: b.name, email: b.email, phone: b.phone, role: 'MEMBER', gymId: req.gymId,
      passwordHash: await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 10), resetToken: token, resetTokenExp: addDays(new Date(), 7),
      memberProfile: { create: { gymId: req.gymId, gender: b.gender, dateOfBirth: b.dateOfBirth, goal: b.goal, branchId: b.branchId || null, trainerId: b.trainerId || null } },
    },
    include: { memberProfile: true },
  });
  const setupUrl = `${env.clientUrls[0]}/reset-password?token=${token}&welcome=1`;
  await notify(user.id, { type: 'WELCOME', gymId: req.gymId, title: 'Welcome to your gym on FITCORE', body: `Your account is ready. Set your password here: ${setupUrl}`, channels: ['EMAIL', 'WHATSAPP'] });
  let subscription = null;
  if (b.planId) subscription = await assignPlan(req, user.memberProfile.id, b.planId, b.paymentMethod || 'CASH');
  await audit(req, 'member.create', { entity: 'MemberProfile', entityId: user.memberProfile.id });
  res.status(201).json({ member: user.memberProfile, subscription, setupUrl: !env.isProd ? setupUrl : undefined });
}));

r.get('/members/:id', ah(async (req, res) => {
  const m = await findOwned('memberProfile', req.params.id, req.gymId, {
    include: {
      user: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true, status: true, createdAt: true } },
      trainer: { include: { user: { select: { name: true } } } }, branch: true,
      subscriptions: { orderBy: { createdAt: 'desc' }, include: { plan: true } },
      attendance: { orderBy: { checkInAt: 'desc' }, take: 30 },
      measurements: { orderBy: { date: 'desc' }, take: 10 },
      achievements: { include: { achievement: true } },
    },
  });
  const payments = await prisma.payment.findMany({ where: { gymId: req.gymId, userId: m.userId, kind: 'MEMBERSHIP' }, orderBy: { createdAt: 'desc' }, include: { invoice: { select: { id: true, number: true } } } });
  res.json({ ...m, payments });
}));

r.patch('/members/:id', validate({ body: z.object({ trainerId: z.string().nullable().optional(), branchId: z.string().nullable().optional(), goal: z.string().optional(), gender: z.string().optional(), heightCm: z.number().optional(), medicalNotes: z.string().optional(), emergencyContact: z.string().optional(), experienceLevel: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(), status: z.enum(['ACTIVE', 'BLOCKED']).optional() }) }), ah(async (req, res) => {
  const m = await findOwned('memberProfile', req.params.id, req.gymId);
  const { status, ...data } = req.body;
  if (data.trainerId) {
    const t = await findOwned('trainerProfile', data.trainerId, req.gymId);
    if (t.id !== m.trainerId) {
      await notify(t.userId, { type: 'MEMBER_ASSIGNED', gymId: req.gymId, title: 'New member assigned', body: 'A member has been assigned to you. Review their goals and create a plan.', link: '/trainer/members' });
      await notify(m.userId, { type: 'TRAINER_ASSIGNED', gymId: req.gymId, title: 'Your trainer is assigned', body: 'Your gym assigned you a personal trainer. Say hi in Messages!', link: '/member/dashboard' });
    }
  }
  if (data.branchId) await findOwned('gymBranch', data.branchId, req.gymId);
  const updated = await prisma.memberProfile.update({ where: { id: m.id }, data });
  if (status) await prisma.user.update({ where: { id: m.userId }, data: { status } });
  await audit(req, 'member.update', { entity: 'MemberProfile', entityId: m.id, meta: req.body });
  res.json(updated);
}));

r.delete('/members/:id', ah(async (req, res) => {
  const m = await findOwned('memberProfile', req.params.id, req.gymId);
  await prisma.$transaction([prisma.memberProfile.update({ where: { id: m.id }, data: { deletedAt: new Date() } }), prisma.user.update({ where: { id: m.userId }, data: { status: 'BLOCKED' } })]);
  await audit(req, 'member.delete', { entity: 'MemberProfile', entityId: m.id });
  res.json({ ok: true });
}));

r.post('/members/:id/subscriptions', validate({ body: z.object({ planId: z.string(), paymentMethod: z.enum(['CASH', 'UPI_OFFLINE', 'CARD_OFFLINE']).default('CASH') }) }), ah(async (req, res) => {
  const sub = await assignPlan(req, req.params.id, req.body.planId, req.body.paymentMethod);
  await audit(req, 'membership.assign', { entity: 'MemberSubscription', entityId: sub.id });
  res.status(201).json(sub);
}));

r.post('/subscriptions/:id/:action', validate({ params: z.object({ id: z.string(), action: z.enum(['freeze', 'unfreeze', 'cancel']) }) }), ah(async (req, res) => {
  const sub = await findOwned('memberSubscription', req.params.id, req.gymId, { include: { member: true } });
  let data;
  if (req.params.action === 'freeze') {
    if (sub.status !== 'ACTIVE') throw badRequest('Only active memberships can be frozen');
    data = { status: 'FROZEN', frozenAt: new Date() };
  } else if (req.params.action === 'unfreeze') {
    if (sub.status !== 'FROZEN') throw badRequest('Membership is not frozen');
    const days = Math.max(1, Math.ceil((Date.now() - sub.frozenAt.getTime()) / 864e5));
    data = { status: 'ACTIVE', frozenAt: null, frozenDays: sub.frozenDays + days, endDate: addDays(sub.endDate, days) };
  } else {
    if (['CANCELLED', 'EXPIRED'].includes(sub.status)) throw badRequest('Membership is already inactive');
    data = { status: 'CANCELLED', cancelledAt: new Date(), autoRenew: false };
  }
  const updated = await prisma.memberSubscription.update({ where: { id: sub.id }, data });
  const label = { freeze: 'frozen', unfreeze: 'resumed', cancel: 'cancelled' }[req.params.action];
  await notify(sub.member.userId, { type: 'MEMBERSHIP', gymId: req.gymId, title: `Membership ${label}`, body: req.params.action === 'unfreeze' ? `Your membership now ends on ${updated.endDate.toDateString()}.` : 'Contact the front desk if you have questions.', link: '/member/membership' });
  await audit(req, `membership.${req.params.action}`, { entity: 'MemberSubscription', entityId: sub.id });
  res.json(updated);
}));

// ───────── Membership plans & coupons ─────────
const planBody = z.object({ name: z.string().min(2), type: z.enum(['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'ANNUAL', 'PT_PACKAGE', 'GROUP_CLASS', 'TRIAL', 'CUSTOM']), description: z.string().optional().nullable(), durationDays: z.number().int().min(1).max(1100), price: z.number().int().min(0), sessionLimit: z.number().int().positive().nullable().optional(), features: z.array(z.string()).default([]), isPopular: z.boolean().default(false), isActive: z.boolean().default(true) });
r.get('/membership-plans', ah(async (req, res) => res.json(await prisma.membershipPlan.findMany({ where: { gymId: req.gymId, deletedAt: null }, orderBy: { price: 'asc' }, include: { _count: { select: { subscriptions: { where: { status: 'ACTIVE' } } } } } }))));
r.post('/membership-plans', validate({ body: planBody }), ah(async (req, res) => {
  const p = await prisma.membershipPlan.create({ data: { ...req.body, gymId: req.gymId } });
  await audit(req, 'membership_plan.create', { entity: 'MembershipPlan', entityId: p.id });
  res.status(201).json(p);
}));
r.put('/membership-plans/:id', validate({ body: planBody.partial() }), ah(async (req, res) => {
  await findOwned('membershipPlan', req.params.id, req.gymId);
  res.json(await prisma.membershipPlan.update({ where: { id: req.params.id }, data: req.body }));
}));
r.delete('/membership-plans/:id', ah(async (req, res) => {
  await findOwned('membershipPlan', req.params.id, req.gymId);
  await prisma.membershipPlan.update({ where: { id: req.params.id }, data: { deletedAt: new Date(), isActive: false } });
  res.json({ ok: true });
}));

const couponBase = z.object({ code: z.string().trim().min(3).max(20).toUpperCase(), description: z.string().optional().nullable(), discountType: z.enum(['PERCENT', 'FLAT']), value: z.number().int().positive(), maxUses: z.number().int().positive().nullable().optional(), validFrom: z.coerce.date().optional(), validTo: z.coerce.date().nullable().optional(), isActive: z.boolean().default(true) });
const percentOk = (c) => c.discountType !== 'PERCENT' || c.value <= 100;
r.get('/coupons', ah(async (req, res) => res.json(await prisma.coupon.findMany({ where: { gymId: req.gymId }, orderBy: { createdAt: 'desc' } }))));
r.post('/coupons', validate({ body: couponBase.refine(percentOk, { message: 'Percent discount cannot exceed 100', path: ['value'] }) }), ah(async (req, res) => res.status(201).json(await prisma.coupon.create({ data: { ...req.body, gymId: req.gymId } }))));
r.put('/coupons/:id', validate({ body: couponBase.partial() }), ah(async (req, res) => {
  await findOwned('coupon', req.params.id, req.gymId);
  res.json(await prisma.coupon.update({ where: { id: req.params.id }, data: req.body }));
}));
r.delete('/coupons/:id', ah(async (req, res) => {
  await findOwned('coupon', req.params.id, req.gymId);
  await prisma.coupon.update({ where: { id: req.params.id }, data: { isActive: false } });
  res.json({ ok: true });
}));

r.get('/users/:id', ah(async (req, res) => {
  const u = await prisma.user.findFirst({ where: { id: req.params.id, gymId: req.gymId } });
  if (!u) throw notFound('User not found');
  res.json(publicUser(u));
}));

r.use(ops);

export default r;
