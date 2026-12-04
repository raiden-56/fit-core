// Gym admin operations. Mounted inside admin.js AFTER authenticate + GYM_ADMIN + requireActiveGym,
// so every handler here runs with req.gymId (tenant) and req.gymPlan set.
import { Router } from 'express';
import { z } from 'zod';
import ExcelJS from 'exceljs';
import { prisma } from '../lib/prisma.js';
import { ah, badRequest, conflict, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { requireActiveGym } from '../middleware/auth.js';
import { pagination, paged, addDays, startOfDay, endOfDay, startOfMonth, monthKey, toCsv } from '../lib/utils.js';
import { bucketByMonth, lastMonths } from '../lib/series.js';
import { findOwned } from '../lib/tenant.js';
import { audit } from '../services/audit.js';
import { notify, notifyMany } from '../services/notify.js';
import { refundPayment } from '../services/payments.js';
import { generateSchedules, assertTrainerFree } from '../services/scheduling.js';
import { recordActivity } from '../services/gamification.js';
import { sendCampaign } from '../jobs/automation.js';
import { cancelBooking } from '../services/booking.js';

const r = Router();

// ───────── Classes (admin can manage every class in the gym) ─────────
export const classBody = z.object({
  name: z.string().trim().min(2).max(80),
  category: z.string().min(2),
  description: z.string().max(2000).optional().nullable(),
  coverUrl: z.string().url().optional().nullable().or(z.literal('')),
  videoUrl: z.string().url().optional().nullable().or(z.literal('')),
  durationMin: z.number().int().min(10).max(240),
  difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).default('BEGINNER'),
  maxParticipants: z.number().int().min(1).max(500),
  fee: z.number().int().min(0).default(0),
  equipment: z.array(z.string()).default([]),
  instructions: z.string().optional().nullable(),
  cancellationPolicy: z.string().optional().nullable(),
  cancelCutoffHours: z.number().int().min(0).max(72).default(2),
  location: z.string().optional().nullable(),
  branchId: z.string().optional().nullable(),
  requiresApproval: z.boolean().default(false),
  recurrence: z.enum(['NONE', 'DAILY', 'WEEKLY', 'MONTHLY']).default('WEEKLY'),
  startTime: z.string().regex(/^\d{2}:\d{2}$/),
  endTime: z.string().regex(/^\d{2}:\d{2}$/),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).default([]),
  date: z.coerce.date().optional(),
  isActive: z.boolean().default(true),
});

r.get('/classes', ah(async (req, res) => {
  res.json(await prisma.class.findMany({
    where: { gymId: req.gymId, deletedAt: null, ...(req.query.trainerId ? { trainerId: req.query.trainerId } : {}), ...(req.query.category ? { category: req.query.category } : {}) },
    orderBy: { startTime: 'asc' },
    include: { trainer: { select: { id: true, user: { select: { name: true } } } }, branch: { select: { name: true } }, _count: { select: { schedules: { where: { status: 'SCHEDULED', startsAt: { gte: new Date() } } } } } },
  }));
}));

r.post('/classes', validate({ body: classBody.extend({ trainerId: z.string() }) }), ah(async (req, res) => {
  const { date, trainerId, ...data } = req.body;
  if (data.startTime >= data.endTime) throw badRequest('End time must be after start time');
  const trainer = await findOwned('trainerProfile', trainerId, req.gymId);
  if (trainer.status !== 'ACTIVE') throw badRequest('Trainer is not active');
  if (data.branchId) await findOwned('gymBranch', data.branchId, req.gymId);
  const cls = await prisma.class.create({ data: { ...data, trainerId, gymId: req.gymId } });
  const result = await generateSchedules(cls, { singleDate: date });
  await audit(req, 'class.create', { entity: 'Class', entityId: cls.id });
  res.status(201).json({ ...cls, scheduling: result });
}));

r.put('/classes/:id', validate({ body: classBody.partial().extend({ trainerId: z.string().optional() }) }), ah(async (req, res) => {
  await findOwned('class', req.params.id, req.gymId);
  const { date, ...data } = req.body;
  if (data.trainerId) await findOwned('trainerProfile', data.trainerId, req.gymId);
  const cls = await prisma.class.update({ where: { id: req.params.id }, data });
  res.json(cls);
}));

r.delete('/classes/:id', ah(async (req, res) => {
  const cls = await findOwned('class', req.params.id, req.gymId);
  await prisma.$transaction([
    prisma.class.update({ where: { id: cls.id }, data: { deletedAt: new Date(), isActive: false } }),
    prisma.classSchedule.updateMany({ where: { classId: cls.id, startsAt: { gte: new Date() }, status: 'SCHEDULED' }, data: { status: 'CANCELLED' } }),
  ]);
  await audit(req, 'class.delete', { entity: 'Class', entityId: cls.id });
  res.json({ ok: true });
}));

r.get('/schedules', ah(async (req, res) => {
  const from = req.query.from ? new Date(req.query.from) : startOfDay();
  const to = req.query.to ? new Date(req.query.to) : addDays(from, 7);
  res.json(await prisma.classSchedule.findMany({
    where: { gymId: req.gymId, startsAt: { gte: from, lt: to } },
    orderBy: { startsAt: 'asc' },
    include: { class: { select: { name: true, category: true, trainer: { select: { user: { select: { name: true } } } } } }, _count: { select: { waitlist: true } } },
  }));
}));

// ───────── Bookings ─────────
r.get('/bookings', ah(async (req, res) => {
  const p = pagination(req.query);
  const where = { gymId: req.gymId, ...(req.query.status ? { status: req.query.status } : {}), ...(req.query.scheduleId ? { scheduleId: req.query.scheduleId } : {}), ...(req.query.upcoming ? { schedule: { startsAt: { gte: new Date() } } } : {}) };
  const [items, total] = await Promise.all([
    prisma.classBooking.findMany({ where, skip: p.skip, take: p.take, orderBy: { createdAt: 'desc' }, include: { member: { include: { user: { select: { name: true, email: true } } } }, schedule: { include: { class: { select: { name: true, category: true } } } } } }),
    prisma.classBooking.count({ where }),
  ]);
  res.json(paged(items, total, p));
}));

r.patch('/bookings/:id', validate({ body: z.object({ status: z.enum(['CONFIRMED', 'REJECTED', 'CANCELLED', 'ATTENDED', 'NO_SHOW']) }) }), ah(async (req, res) => {
  const b = await findOwned('classBooking', req.params.id, req.gymId, { include: { member: true, schedule: { include: { class: true } } } });
  if (['CANCELLED', 'REJECTED'].includes(req.body.status)) {
    await cancelBooking(b, { by: 'admin', status: req.body.status });
  } else {
    await prisma.classBooking.update({ where: { id: b.id }, data: { status: req.body.status } });
    if (req.body.status === 'ATTENDED') {
      await prisma.attendance.create({ data: { gymId: req.gymId, memberId: b.memberId, scheduleId: b.scheduleId, method: 'MANUAL' } });
      await recordActivity(b.memberId, 'CLASS');
    }
  }
  await notify(b.member.userId, { type: 'BOOKING', gymId: req.gymId, title: `Booking ${req.body.status.toLowerCase().replace('_', ' ')}`, body: `${b.schedule.class.name} on ${b.schedule.startsAt.toLocaleString('en-IN')}`, link: '/member/bookings' });
  res.json(await prisma.classBooking.findUnique({ where: { id: b.id } }));
}));

// ───────── Attendance ─────────
r.get('/attendance', ah(async (req, res) => {
  const p = pagination(req.query, { defaultSize: 50 });
  const from = req.query.from ? startOfDay(new Date(req.query.from)) : startOfDay(addDays(new Date(), -6));
  const to = req.query.to ? endOfDay(new Date(req.query.to)) : endOfDay();
  const where = { gymId: req.gymId, checkInAt: { gte: from, lte: to }, ...(req.query.memberId ? { memberId: req.query.memberId } : {}) };
  const [items, total, all] = await Promise.all([
    prisma.attendance.findMany({ where, skip: p.skip, take: p.take, orderBy: { checkInAt: 'desc' }, include: { member: { include: { user: { select: { name: true, avatarUrl: true } } } }, schedule: { include: { class: { select: { name: true } } } } } }),
    prisma.attendance.count({ where }),
    prisma.attendance.findMany({ where, select: { checkInAt: true } }),
  ]);
  const byHour = Array.from({ length: 24 }, (_, h) => ({ hour: `${String(h).padStart(2, '0')}:00`, value: 0 }));
  for (const a of all) byHour[new Date(a.checkInAt).getHours()].value++;
  res.json({ ...paged(items, total, p), byHour: byHour.filter((h, i) => i >= 5 && i <= 22) });
}));

r.post('/attendance/check-in', validate({ body: z.object({ memberId: z.string().optional(), qrCode: z.string().optional() }).refine((b) => b.memberId || b.qrCode, 'memberId or qrCode required') }), ah(async (req, res) => {
  const member = await prisma.memberProfile.findFirst({ where: { gymId: req.gymId, deletedAt: null, ...(req.body.qrCode ? { qrCode: req.body.qrCode } : { id: req.body.memberId }) }, include: { user: { select: { name: true } }, subscriptions: { where: { status: 'ACTIVE', endDate: { gte: new Date() } }, take: 1 } } });
  if (!member) throw notFound('Member not found at this gym');
  if (!member.subscriptions.length) throw badRequest(`${member.user.name} has no active membership`);
  const already = await prisma.attendance.findFirst({ where: { memberId: member.id, checkInAt: { gte: startOfDay() }, scheduleId: null } });
  if (already) throw conflict(`${member.user.name} already checked in today`);
  const a = await prisma.attendance.create({ data: { gymId: req.gymId, memberId: member.id, method: req.body.qrCode ? 'QR' : 'MANUAL' } });
  await recordActivity(member.id, 'CHECKIN');
  res.status(201).json({ ...a, memberName: member.user.name });
}));

// ───────── Payments (MEMBERSHIP ledger only) ─────────
r.get('/payments', ah(async (req, res) => {
  const p = pagination(req.query);
  const where = { gymId: req.gymId, kind: 'MEMBERSHIP', ...(req.query.status ? { status: req.query.status } : {}), ...(req.query.purpose ? { purpose: req.query.purpose } : {}), ...(req.query.q ? { user: { name: { contains: req.query.q, mode: 'insensitive' } } } : {}) };
  const [items, total, today, month, pending, refunded] = await Promise.all([
    prisma.payment.findMany({ where, skip: p.skip, take: p.take, orderBy: { createdAt: 'desc' }, include: { user: { select: { name: true, email: true } }, invoice: { select: { id: true, number: true } }, refunds: true } }),
    prisma.payment.count({ where }),
    prisma.payment.aggregate({ where: { gymId: req.gymId, kind: 'MEMBERSHIP', status: 'PAID', paidAt: { gte: startOfDay() } }, _sum: { amount: true } }),
    prisma.payment.aggregate({ where: { gymId: req.gymId, kind: 'MEMBERSHIP', status: 'PAID', paidAt: { gte: startOfMonth() } }, _sum: { amount: true } }),
    prisma.memberSubscription.aggregate({ where: { gymId: req.gymId, status: 'PENDING' }, _sum: { amount: true } }),
    prisma.refund.aggregate({ where: { payment: { gymId: req.gymId, kind: 'MEMBERSHIP' } }, _sum: { amount: true } }),
  ]);
  res.json({ ...paged(items, total, p), summary: { today: today._sum.amount || 0, month: month._sum.amount || 0, pending: pending._sum.amount || 0, refunded: refunded._sum.amount || 0 } });
}));

r.post('/payments/:id/refund', validate({ body: z.object({ amount: z.number().int().positive().optional(), reason: z.string().min(3) }) }), ah(async (req, res) => {
  const p = await prisma.payment.findFirst({ where: { id: req.params.id, gymId: req.gymId, kind: 'MEMBERSHIP' } });
  if (!p) throw notFound('Payment not found');
  const refund = await refundPayment(p.id, req.body);
  await notify(p.userId, { type: 'REFUND', gymId: req.gymId, title: 'Refund issued', body: `₹${(refund.amount / 100).toLocaleString('en-IN')} has been refunded. ${req.body.reason}`, link: '/member/payments', channels: ['EMAIL'] });
  await audit(req, 'payment.refund', { entity: 'Payment', entityId: p.id, meta: req.body });
  res.json(refund);
}));

// ───────── Expenses ─────────
const expenseBody = z.object({ category: z.string().min(2), amount: z.number().int().positive(), date: z.coerce.date(), description: z.string().optional().nullable() });
r.get('/expenses', ah(async (req, res) => {
  const from = req.query.from ? new Date(req.query.from) : startOfMonth(addDays(new Date(), -150));
  const items = await prisma.expense.findMany({ where: { gymId: req.gymId, date: { gte: from } }, orderBy: { date: 'desc' } });
  const byCategory = Object.values(items.reduce((a, e) => { a[e.category] = a[e.category] || { name: e.category, value: 0 }; a[e.category].value += e.amount; return a; }, {}));
  res.json({ items, byCategory, monthly: bucketByMonth(items, 'date', { months: 6, valueFn: (e) => e.amount }) });
}));
r.post('/expenses', validate({ body: expenseBody }), ah(async (req, res) => res.status(201).json(await prisma.expense.create({ data: { ...req.body, gymId: req.gymId } }))));
r.put('/expenses/:id', validate({ body: expenseBody.partial() }), ah(async (req, res) => { await findOwned('expense', req.params.id, req.gymId); res.json(await prisma.expense.update({ where: { id: req.params.id }, data: req.body })); }));
r.delete('/expenses/:id', ah(async (req, res) => { await findOwned('expense', req.params.id, req.gymId); await prisma.expense.delete({ where: { id: req.params.id } }); res.json({ ok: true }); }));

// ───────── Trainer payroll ─────────
async function computePayroll(gymId, period) {
  const [y, m] = period.split('-').map(Number);
  const from = new Date(y, m - 1, 1); const to = new Date(y, m, 1);
  const trainers = await prisma.trainerProfile.findMany({ where: { gymId, status: 'ACTIVE', deletedAt: null }, include: { user: { select: { name: true } } } });
  const out = [];
  for (const t of trainers) {
    const sessions = await prisma.personalTrainingSession.findMany({ where: { trainerId: t.id, status: 'COMPLETED', startsAt: { gte: from, lt: to } }, select: { fee: true } });
    const ptRevenue = sessions.reduce((s, x) => s + x.fee, 0);
    const commission = Math.round((ptRevenue * t.commissionPct) / 100);
    const existing = await prisma.trainerPayout.findUnique({ where: { trainerId_period: { trainerId: t.id, period } } });
    out.push({ trainerId: t.id, name: t.user.name, salary: t.monthlySalary, sessions: sessions.length, ptRevenue, commissionPct: t.commissionPct, commission, total: t.monthlySalary + commission, payout: existing });
  }
  return out;
}
r.get('/payroll', ah(async (req, res) => res.json(await computePayroll(req.gymId, req.query.period || monthKey(new Date())))));
r.post('/payroll/:trainerId/pay', validate({ body: z.object({ period: z.string().regex(/^\d{4}-\d{2}$/) }) }), ah(async (req, res) => {
  await findOwned('trainerProfile', req.params.trainerId, req.gymId);
  const row = (await computePayroll(req.gymId, req.body.period)).find((x) => x.trainerId === req.params.trainerId);
  if (!row) throw notFound('Trainer not in payroll');
  const payout = await prisma.trainerPayout.upsert({
    where: { trainerId_period: { trainerId: row.trainerId, period: req.body.period } },
    update: { status: 'PAID', paidAt: new Date(), salary: row.salary, commission: row.commission, sessions: row.sessions, total: row.total },
    create: { gymId: req.gymId, trainerId: row.trainerId, period: req.body.period, salary: row.salary, commission: row.commission, sessions: row.sessions, total: row.total, status: 'PAID', paidAt: new Date() },
  });
  const t = await prisma.trainerProfile.findUnique({ where: { id: row.trainerId } });
  await notify(t.userId, { type: 'PAYOUT', gymId: req.gymId, title: 'Payout processed', body: `₹${(row.total / 100).toLocaleString('en-IN')} for ${req.body.period} has been marked as paid.`, link: '/trainer/earnings' });
  await audit(req, 'payroll.pay', { entity: 'TrainerPayout', entityId: payout.id, meta: { period: req.body.period, total: row.total } });
  res.json(payout);
}));

// ───────── Reports ─────────
async function buildReports(gymId) {
  const keys = lastMonths(12);
  const since = new Date(new Date().getFullYear(), new Date().getMonth() - 11, 1);
  const [members, attendance, payments, subs, schedules, trainers, expenses] = await Promise.all([
    prisma.memberProfile.findMany({ where: { gymId }, select: { joinedAt: true, deletedAt: true } }),
    prisma.attendance.findMany({ where: { gymId, checkInAt: { gte: since } }, select: { checkInAt: true, memberId: true } }),
    prisma.payment.findMany({ where: { gymId, kind: 'MEMBERSHIP', status: { in: ['PAID', 'PARTIALLY_REFUNDED'] }, paidAt: { gte: since } }, select: { amount: true, paidAt: true, purpose: true } }),
    prisma.memberSubscription.findMany({ where: { gymId, createdAt: { gte: since } }, select: { createdAt: true, status: true, memberId: true } }),
    prisma.classSchedule.findMany({ where: { gymId, startsAt: { gte: addDays(new Date(), -60), lte: new Date() }, status: { not: 'CANCELLED' } }, include: { class: { select: { name: true, category: true } } } }),
    prisma.trainerProfile.findMany({ where: { gymId, deletedAt: null }, include: { user: { select: { name: true } }, _count: { select: { members: true, classes: true } }, ptSessions: { where: { status: 'COMPLETED' }, select: { fee: true } } } }),
    prisma.expense.findMany({ where: { gymId, date: { gte: since } }, select: { amount: true, date: true } }),
  ]);
  // Renewals: a subscription is a renewal if the member already had an earlier one.
  const seen = new Set(); const renewals = [];
  for (const s of [...subs].sort((a, b) => a.createdAt - b.createdAt)) { if (seen.has(s.memberId)) renewals.push(s); seen.add(s.memberId); }
  // Retention: of members who joined 3+ months ago, how many checked in during the last 30 days.
  const cohort = await prisma.memberProfile.findMany({ where: { gymId, deletedAt: null, joinedAt: { lte: addDays(new Date(), -90) } }, select: { id: true } });
  const recentActive = new Set(attendance.filter((a) => a.checkInAt >= addDays(new Date(), -30)).map((a) => a.memberId));
  const classOcc = Object.values(schedules.reduce((acc, s) => {
    const k = s.class.name; acc[k] = acc[k] || { name: k, category: s.class.category, sessions: 0, booked: 0, capacity: 0 };
    acc[k].sessions++; acc[k].booked += s.bookedCount; acc[k].capacity += s.capacity; return acc;
  }, {})).map((c) => ({ ...c, occupancy: c.capacity ? Math.round((c.booked / c.capacity) * 100) : 0 }));
  const revenue = bucketByMonth(payments, 'paidAt', { keys, valueFn: (p) => p.amount });
  const exp = bucketByMonth(expenses, 'date', { keys, valueFn: (e) => e.amount });
  return {
    memberGrowth: bucketByMonth(members, 'joinedAt', { keys }),
    attendance: bucketByMonth(attendance, 'checkInAt', { keys }),
    revenue: revenue.map((r, i) => ({ ...r, expenses: exp[i].value, profit: r.value - exp[i].value })),
    revenueByPurpose: Object.values(payments.reduce((a, p) => { a[p.purpose] = a[p.purpose] || { name: p.purpose.replace('_', ' '), value: 0 }; a[p.purpose].value += p.amount; return a; }, {})),
    renewals: bucketByMonth(renewals, 'createdAt', { keys }),
    classOccupancy: classOcc.sort((a, b) => b.occupancy - a.occupancy),
    trainerPerformance: trainers.map((t) => ({ name: t.user.name, members: t._count.members, classes: t._count.classes, sessions: t.ptSessions.length, revenue: t.ptSessions.reduce((s, x) => s + x.fee, 0), rating: t.rating })),
    retention: { cohort: cohort.length, active: cohort.filter((c) => recentActive.has(c.id)).length, rate: cohort.length ? Math.round((cohort.filter((c) => recentActive.has(c.id)).length / cohort.length) * 100) : 0 },
    taxSummary: { gross: payments.reduce((s, p) => s + p.amount, 0), gst: payments.reduce((s, p) => s + (p.amount - Math.round(p.amount / 1.18)), 0) },
  };
}

r.get('/reports', ah(async (req, res) => res.json(await buildReports(req.gymId))));

r.get('/reports/export.xlsx', ah(async (req, res) => {
  const data = await buildReports(req.gymId);
  const wb = new ExcelJS.Workbook(); wb.creator = 'FITCORE';
  const add = (name, rows) => {
    const ws = wb.addWorksheet(name);
    if (!rows.length) return;
    ws.columns = Object.keys(rows[0]).map((k) => ({ header: k, key: k, width: 18 }));
    ws.getRow(1).font = { bold: true };
    rows.forEach((r) => ws.addRow(r));
  };
  add('Member growth', data.memberGrowth.map(({ month, value }) => ({ month, newMembers: value })));
  add('Attendance', data.attendance.map(({ month, value }) => ({ month, checkIns: value })));
  add('Revenue', data.revenue.map(({ month, value, expenses, profit }) => ({ month, revenueINR: value / 100, expensesINR: expenses / 100, profitINR: profit / 100 })));
  add('Renewals', data.renewals.map(({ month, value }) => ({ month, renewals: value })));
  add('Class occupancy', data.classOccupancy);
  add('Trainers', data.trainerPerformance.map((t) => ({ ...t, revenue: t.revenue / 100 })));
  res.header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').attachment('fitcore-reports.xlsx');
  await wb.xlsx.write(res);
  res.end();
}));

r.get('/reports/:type.csv', ah(async (req, res) => {
  const data = await buildReports(req.gymId);
  const map = { members: data.memberGrowth, attendance: data.attendance, revenue: data.revenue, renewals: data.renewals, classes: data.classOccupancy, trainers: data.trainerPerformance };
  const rows = map[req.params.type];
  if (!rows) throw notFound('Unknown report');
  res.header('Content-Type', 'text/csv').attachment(`${req.params.type}.csv`).send(toCsv(rows.map(({ key, ...rest }) => rest)));
}));

// ───────── CRM: leads & campaigns (Professional+) ─────────
const crm = Router();
crm.use(requireActiveGym('crm'));
const leadBody = z.object({ name: z.string().min(2), email: z.string().email().optional().nullable().or(z.literal('')), phone: z.string().optional().nullable(), source: z.string().optional().nullable(), interest: z.string().optional().nullable(), status: z.enum(['NEW', 'CONTACTED', 'TRIAL', 'CONVERTED', 'LOST']).default('NEW'), trialDate: z.coerce.date().optional().nullable(), followUpAt: z.coerce.date().optional().nullable(), notes: z.string().optional().nullable() });
crm.get('/leads', ah(async (req, res) => {
  const where = { gymId: req.gymId, ...(req.query.status ? { status: req.query.status } : {}), ...(req.query.q ? { OR: [{ name: { contains: req.query.q, mode: 'insensitive' } }, { phone: { contains: req.query.q } }] } : {}) };
  const [items, funnel] = await Promise.all([prisma.lead.findMany({ where, orderBy: { createdAt: 'desc' } }), prisma.lead.groupBy({ by: ['status'], where: { gymId: req.gymId }, _count: true })]);
  const total = funnel.reduce((s, f) => s + f._count, 0);
  const converted = funnel.find((f) => f.status === 'CONVERTED')?._count || 0;
  res.json({ items, funnel, conversionRate: total ? Math.round((converted / total) * 100) : 0 });
}));
crm.post('/leads', validate({ body: leadBody }), ah(async (req, res) => res.status(201).json(await prisma.lead.create({ data: { ...req.body, gymId: req.gymId } }))));
crm.put('/leads/:id', validate({ body: leadBody.partial() }), ah(async (req, res) => {
  await findOwned('lead', req.params.id, req.gymId);
  res.json(await prisma.lead.update({ where: { id: req.params.id }, data: { ...req.body, ...(req.body.status === 'CONVERTED' ? { convertedAt: new Date() } : {}) } }));
}));
crm.delete('/leads/:id', ah(async (req, res) => { await findOwned('lead', req.params.id, req.gymId); await prisma.lead.delete({ where: { id: req.params.id } }); res.json({ ok: true }); }));

const campaignBody = z.object({ name: z.string().min(2), channel: z.enum(['IN_APP', 'EMAIL', 'SMS', 'WHATSAPP']), audience: z.enum(['ALL_MEMBERS', 'EXPIRING', 'INACTIVE', 'EXPIRED']), subject: z.string().optional().nullable(), message: z.string().min(5).max(1000), scheduledAt: z.coerce.date().optional().nullable() });
crm.get('/campaigns', ah(async (req, res) => res.json(await prisma.campaign.findMany({ where: { gymId: req.gymId }, orderBy: { createdAt: 'desc' } }))));
crm.post('/campaigns', validate({ body: campaignBody }), ah(async (req, res) => res.status(201).json(await prisma.campaign.create({ data: { ...req.body, gymId: req.gymId, status: req.body.scheduledAt ? 'SCHEDULED' : 'DRAFT' } }))));
crm.post('/campaigns/:id/send', ah(async (req, res) => {
  const c = await findOwned('campaign', req.params.id, req.gymId);
  if (c.status === 'SENT') throw badRequest('Campaign already sent');
  const result = await sendCampaign(c);
  await audit(req, 'campaign.send', { entity: 'Campaign', entityId: c.id, meta: result });
  res.json(result);
}));
crm.delete('/campaigns/:id', ah(async (req, res) => { await findOwned('campaign', req.params.id, req.gymId); await prisma.campaign.delete({ where: { id: req.params.id } }); res.json({ ok: true }); }));
r.use(crm);

// ───────── Gamification: challenges ─────────
const challengeBody = z.object({ title: z.string().min(3), description: z.string().optional().nullable(), period: z.enum(['WEEKLY', 'MONTHLY']), metric: z.enum(['WORKOUTS', 'ATTENDANCE', 'CLASSES']), target: z.number().int().min(1), points: z.number().int().min(0).default(100), startDate: z.coerce.date(), endDate: z.coerce.date() });
r.get('/challenges', ah(async (req, res) => res.json(await prisma.challenge.findMany({ where: { gymId: req.gymId }, orderBy: { startDate: 'desc' }, include: { _count: { select: { participants: true } }, participants: { where: { completedAt: { not: null } }, select: { memberId: true } } } }))));
r.post('/challenges', validate({ body: challengeBody }), ah(async (req, res) => {
  const c = await prisma.challenge.create({ data: { ...req.body, gymId: req.gymId } });
  const members = await prisma.memberProfile.findMany({ where: { gymId: req.gymId, deletedAt: null }, select: { userId: true } });
  await notifyMany(members.map((m) => m.userId), { type: 'CHALLENGE', gymId: req.gymId, title: `New challenge: ${c.title}`, body: `${c.description || ''} Earn ${c.points} points!`.trim(), link: '/member/dashboard' });
  res.status(201).json(c);
}));
r.delete('/challenges/:id', ah(async (req, res) => { await findOwned('challenge', req.params.id, req.gymId); await prisma.challenge.delete({ where: { id: req.params.id } }); res.json({ ok: true }); }));
r.get('/leaderboard', ah(async (req, res) => res.json(await prisma.memberProfile.findMany({ where: { gymId: req.gymId, deletedAt: null }, orderBy: { points: 'desc' }, take: 20, select: { id: true, points: true, currentStreak: true, user: { select: { name: true, avatarUrl: true } } } }))));

// ───────── Equipment (Professional+) ─────────
const eq = Router();
eq.use(requireActiveGym('equipment'));
const equipmentBody = z.object({ name: z.string().min(2), category: z.string().min(2), brand: z.string().optional().nullable(), quantity: z.number().int().min(1).default(1), condition: z.enum(['NEW', 'GOOD', 'FAIR', 'NEEDS_REPAIR', 'OUT_OF_SERVICE']).default('GOOD'), status: z.enum(['AVAILABLE', 'IN_USE', 'MAINTENANCE']).default('AVAILABLE'), purchaseDate: z.coerce.date().optional().nullable(), purchasePrice: z.number().int().optional().nullable(), nextMaintenanceAt: z.coerce.date().optional().nullable(), branchId: z.string().optional().nullable() });
eq.get('/equipment', ah(async (req, res) => res.json(await prisma.equipment.findMany({ where: { gymId: req.gymId, deletedAt: null }, orderBy: { name: 'asc' }, include: { branch: { select: { name: true } }, maintenance: { orderBy: { date: 'desc' }, take: 3 } } }))));
eq.post('/equipment', validate({ body: equipmentBody }), ah(async (req, res) => {
  if (req.body.branchId) await findOwned('gymBranch', req.body.branchId, req.gymId);
  res.status(201).json(await prisma.equipment.create({ data: { ...req.body, gymId: req.gymId } }));
}));
eq.put('/equipment/:id', validate({ body: equipmentBody.partial() }), ah(async (req, res) => { await findOwned('equipment', req.params.id, req.gymId); res.json(await prisma.equipment.update({ where: { id: req.params.id }, data: req.body })); }));
eq.delete('/equipment/:id', ah(async (req, res) => { await findOwned('equipment', req.params.id, req.gymId); await prisma.equipment.update({ where: { id: req.params.id }, data: { deletedAt: new Date() } }); res.json({ ok: true }); }));
eq.post('/equipment/:id/maintenance', validate({ body: z.object({ description: z.string().min(3), cost: z.number().int().min(0).default(0), performedBy: z.string().optional().nullable(), date: z.coerce.date().optional(), nextDueAt: z.coerce.date().optional().nullable() }) }), ah(async (req, res) => {
  const e = await findOwned('equipment', req.params.id, req.gymId);
  const rec = await prisma.maintenanceRecord.create({ data: { ...req.body, equipmentId: e.id } });
  await prisma.equipment.update({ where: { id: e.id }, data: { nextMaintenanceAt: req.body.nextDueAt ?? e.nextMaintenanceAt, status: 'AVAILABLE', condition: e.condition === 'NEEDS_REPAIR' ? 'GOOD' : e.condition } });
  res.status(201).json(rec);
}));
r.use(eq);

// ───────── Support tickets raised by this gym's members/trainers ─────────
r.get('/tickets', ah(async (req, res) => res.json(await prisma.supportTicket.findMany({ where: { gymId: req.gymId, scope: 'GYM', ...(req.query.status ? { status: req.query.status } : {}) }, orderBy: [{ status: 'asc' }, { updatedAt: 'desc' }], include: { createdBy: { select: { name: true, role: true } }, replies: { include: { author: { select: { name: true, role: true } } }, orderBy: { createdAt: 'asc' } } } }))));
r.post('/tickets/:id/reply', validate({ body: z.object({ body: z.string().min(1), status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional() }) }), ah(async (req, res) => {
  const t = await findOwned('supportTicket', req.params.id, req.gymId);
  await prisma.ticketReply.create({ data: { ticketId: t.id, authorId: req.user.id, body: req.body.body } });
  const updated = await prisma.supportTicket.update({ where: { id: t.id }, data: { status: req.body.status || 'IN_PROGRESS', assignedToId: req.user.id } });
  await notify(t.createdById, { type: 'TICKET', gymId: req.gymId, title: `Support ticket updated: ${t.subject}`, body: req.body.body.slice(0, 140), link: '/support' });
  res.json(updated);
}));
r.patch('/tickets/:id', validate({ body: z.object({ status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(), priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional() }) }), ah(async (req, res) => { await findOwned('supportTicket', req.params.id, req.gymId); res.json(await prisma.supportTicket.update({ where: { id: req.params.id }, data: req.body })); }));

// ───────── Announcements & reviews ─────────
r.get('/announcements', ah(async (req, res) => res.json(await prisma.announcement.findMany({ where: { gymId: req.gymId }, orderBy: { createdAt: 'desc' }, take: 50, include: { author: { select: { name: true } } } }))));
r.post('/announcements', validate({ body: z.object({ title: z.string().min(3), body: z.string().min(3), audience: z.enum(['ALL', 'MEMBERS', 'TRAINERS']), channels: z.array(z.enum(['EMAIL', 'SMS', 'WHATSAPP'])).default([]) }) }), ah(async (req, res) => {
  const { channels, ...data } = req.body;
  const a = await prisma.announcement.create({ data: { ...data, gymId: req.gymId, authorId: req.user.id } });
  const roles = data.audience === 'ALL' ? ['MEMBER', 'TRAINER'] : data.audience === 'MEMBERS' ? ['MEMBER'] : ['TRAINER'];
  const users = await prisma.user.findMany({ where: { gymId: req.gymId, role: { in: roles }, status: 'ACTIVE', deletedAt: null }, select: { id: true } });
  await notifyMany(users.map((u) => u.id), { type: 'ANNOUNCEMENT', gymId: req.gymId, title: data.title, body: data.body, channels });
  res.status(201).json({ ...a, recipients: users.length });
}));
r.get('/reviews', ah(async (req, res) => res.json(await prisma.review.findMany({ where: { gymId: req.gymId }, orderBy: { createdAt: 'desc' }, take: 100, include: { author: { select: { name: true } }, trainer: { select: { user: { select: { name: true } } } }, class: { select: { name: true } } } }))));

export default r;
