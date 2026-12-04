import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ah, badRequest, forbidden, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { authenticate, authorize, requireGym, requireTrainerProfile } from '../middleware/auth.js';
import { addDays, startOfDay, endOfDay, startOfMonth, bmi, overlaps } from '../lib/utils.js';
import { bucketByMonth, bucketByDay } from '../lib/series.js';
import { audit } from '../services/audit.js';
import { notify, notifyMany } from '../services/notify.js';
import { generateSchedules, assertTrainerFree, availableSlots } from '../services/scheduling.js';
import { cancelBooking } from '../services/booking.js';
import { recordActivity } from '../services/gamification.js';
import { generateWorkout, generateNutrition, resolveExercises } from '../services/ai.js';
import { classBody } from './adminOps.js';

const r = Router();
r.use(authenticate, authorize('TRAINER'), requireGym);

// Profile endpoints work while awaiting approval; everything else needs an ACTIVE trainer.
const profileBody = z.object({
  headline: z.string().max(120).optional().nullable(),
  bio: z.string().max(3000).optional().nullable(),
  experienceYears: z.number().int().min(0).max(60).optional(),
  certifications: z.array(z.string()).optional(),
  languages: z.array(z.string()).optional(),
  sessionFee: z.number().int().min(0).optional(),
  socialLinks: z.record(z.string()).optional(),
  specializationIds: z.array(z.string()).optional(),
  branchId: z.string().nullable().optional(),
});

r.get('/profile', ah(async (req, res) => {
  res.json(await prisma.trainerProfile.findUnique({ where: { id: req.trainer.id }, include: { user: { select: { name: true, email: true, phone: true, avatarUrl: true } }, specializations: true, availability: true, branch: true, gym: { select: { name: true, slug: true } }, reviews: { orderBy: { createdAt: 'desc' }, take: 10, include: { author: { select: { name: true } } } } } }));
}));
r.put('/profile', validate({ body: profileBody }), ah(async (req, res) => {
  const { specializationIds, ...data } = req.body;
  if (data.branchId && !(await prisma.gymBranch.findFirst({ where: { id: data.branchId, gymId: req.gymId } }))) throw notFound('Branch not found');
  const t = await prisma.trainerProfile.update({ where: { id: req.trainer.id }, data: { ...data, ...(specializationIds ? { specializations: { set: specializationIds.map((id) => ({ id })) } } : {}) } });
  res.json(t);
}));
r.get('/branches', ah(async (req, res) => res.json(await prisma.gymBranch.findMany({ where: { gymId: req.gymId, deletedAt: null }, select: { id: true, name: true } }))));

r.use(requireTrainerProfile);
const T = (req) => req.trainer.id;

// Trainers may only touch members assigned to them.
async function assignedMember(req, memberId, include) {
  const m = await prisma.memberProfile.findFirst({ where: { id: memberId, trainerId: T(req), gymId: req.gymId, deletedAt: null }, include });
  if (!m) throw notFound('Member not found in your client list');
  return m;
}
async function ownClass(req, id) {
  const c = await prisma.class.findFirst({ where: { id, trainerId: T(req), gymId: req.gymId, deletedAt: null } });
  if (!c) throw notFound('Class not found');
  return c;
}
async function ownSchedule(req, id, include) {
  const s = await prisma.classSchedule.findFirst({ where: { id, gymId: req.gymId, class: { trainerId: T(req) } }, include: { class: true, ...include } });
  if (!s) throw notFound('Session not found');
  return s;
}

// ───────── Dashboard ─────────
r.get('/dashboard', ah(async (req, res) => {
  const tid = T(req);
  const [todayClasses, upcomingPt, members, pendingPt, pendingBookings, monthSessions, reviews, weekSchedules, aiDrafts] = await Promise.all([
    prisma.classSchedule.findMany({ where: { class: { trainerId: tid }, status: { not: 'CANCELLED' }, startsAt: { gte: startOfDay(), lte: endOfDay() } }, orderBy: { startsAt: 'asc' }, include: { class: { select: { name: true, category: true, location: true } } } }),
    prisma.personalTrainingSession.findMany({ where: { trainerId: tid, status: 'ACCEPTED', startsAt: { gte: new Date() } }, orderBy: { startsAt: 'asc' }, take: 6, include: { member: { include: { user: { select: { name: true, avatarUrl: true } } } } } }),
    prisma.memberProfile.count({ where: { trainerId: tid, deletedAt: null } }),
    prisma.personalTrainingSession.count({ where: { trainerId: tid, status: 'REQUESTED' } }),
    prisma.classBooking.count({ where: { status: 'PENDING', schedule: { class: { trainerId: tid, requiresApproval: true }, startsAt: { gte: new Date() } } } }),
    prisma.personalTrainingSession.findMany({ where: { trainerId: tid, status: 'COMPLETED', startsAt: { gte: startOfMonth() } }, select: { fee: true } }),
    prisma.review.findMany({ where: { trainerId: tid }, orderBy: { createdAt: 'desc' }, take: 4, include: { author: { select: { name: true } } } }),
    prisma.classSchedule.findMany({ where: { class: { trainerId: tid }, status: { not: 'CANCELLED' }, startsAt: { gte: addDays(startOfDay(), -13), lte: endOfDay() } }, select: { startsAt: true } }),
    prisma.workoutPlan.count({ where: { trainerId: tid, aiApproved: false, deletedAt: null } }),
  ]);
  const commission = Math.round((monthSessions.reduce((s, x) => s + x.fee, 0) * req.trainer.commissionPct) / 100);
  res.json({
    stats: { members, todayClasses: todayClasses.length, upcomingSessions: upcomingPt.length, pendingRequests: pendingPt + pendingBookings, monthSessions: monthSessions.length, monthEarnings: req.trainer.monthlySalary + commission, rating: req.trainer.rating, reviewCount: req.trainer.reviewCount, aiDrafts },
    todayClasses, upcomingPt, reviews,
    activitySeries: bucketByDay(weekSchedules, 'startsAt', 14),
  });
}));

// ───────── Availability & leave ─────────
r.get('/availability', ah(async (req, res) => res.json({ slots: await prisma.trainerAvailability.findMany({ where: { trainerId: T(req) }, orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }] }), leaves: await prisma.trainerLeave.findMany({ where: { trainerId: T(req) }, orderBy: { startDate: 'desc' } }) })));
r.put('/availability', validate({ body: z.object({ slots: z.array(z.object({ dayOfWeek: z.number().int().min(0).max(6), startTime: z.string().regex(/^\d{2}:\d{2}$/), endTime: z.string().regex(/^\d{2}:\d{2}$/) }).refine((s) => s.startTime < s.endTime, 'End must be after start')) }) }), ah(async (req, res) => {
  await prisma.$transaction([prisma.trainerAvailability.deleteMany({ where: { trainerId: T(req) } }), prisma.trainerAvailability.createMany({ data: req.body.slots.map((s) => ({ ...s, trainerId: T(req) })) })]);
  res.json(await prisma.trainerAvailability.findMany({ where: { trainerId: T(req) } }));
}));
r.post('/leaves', validate({ body: z.object({ startDate: z.coerce.date(), endDate: z.coerce.date(), reason: z.string().max(300).optional() }).refine((l) => l.endDate >= l.startDate, 'End date must be after start date') }), ah(async (req, res) => {
  const leave = await prisma.trainerLeave.create({ data: { ...req.body, trainerId: T(req) } });
  const admins = await prisma.user.findMany({ where: { gymId: req.gymId, role: 'GYM_ADMIN' }, select: { id: true } });
  await notifyMany(admins.map((a) => a.id), { type: 'LEAVE_REQUEST', gymId: req.gymId, title: 'Leave request', body: `${req.user.name} requested leave ${req.body.startDate.toDateString()} – ${req.body.endDate.toDateString()}.`, link: '/admin/trainers' });
  res.status(201).json(leave);
}));
r.get('/slots', ah(async (req, res) => res.json(await availableSlots(T(req), req.query.date || new Date(), Number(req.query.duration) || 60))));

// ───────── Classes ─────────
r.get('/classes', ah(async (req, res) => {
  res.json(await prisma.class.findMany({
    where: { trainerId: T(req), deletedAt: null }, orderBy: { startTime: 'asc' },
    include: { branch: { select: { name: true } }, schedules: { where: { startsAt: { gte: startOfDay() }, status: 'SCHEDULED' }, orderBy: { startsAt: 'asc' }, take: 5, include: { _count: { select: { waitlist: true } } } }, _count: { select: { reviews: true } } },
  }));
}));
r.post('/classes', validate({ body: classBody }), ah(async (req, res) => {
  const { date, ...data } = req.body;
  if (data.startTime >= data.endTime) throw badRequest('End time must be after start time');
  if (data.branchId && !(await prisma.gymBranch.findFirst({ where: { id: data.branchId, gymId: req.gymId } }))) throw notFound('Branch not found');
  const cls = await prisma.class.create({ data: { ...data, trainerId: T(req), gymId: req.gymId } });
  const scheduling = await generateSchedules(cls, { singleDate: date });
  await audit(req, 'class.create', { entity: 'Class', entityId: cls.id });
  res.status(201).json({ ...cls, scheduling });
}));
r.put('/classes/:id', validate({ body: classBody.partial() }), ah(async (req, res) => {
  await ownClass(req, req.params.id);
  const { date, ...data } = req.body;
  const cls = await prisma.class.update({ where: { id: req.params.id }, data });
  if (data.maxParticipants) await prisma.classSchedule.updateMany({ where: { classId: cls.id, startsAt: { gte: new Date() }, status: 'SCHEDULED' }, data: { capacity: data.maxParticipants } });
  res.json(cls);
}));
r.delete('/classes/:id', ah(async (req, res) => {
  const cls = await ownClass(req, req.params.id);
  const upcoming = await prisma.classSchedule.findMany({ where: { classId: cls.id, startsAt: { gte: new Date() }, status: 'SCHEDULED' }, include: { bookings: { where: { status: { in: ['CONFIRMED', 'PENDING'] } } } } });
  for (const s of upcoming) for (const b of s.bookings) await cancelBooking(b, { by: 'trainer' });
  await prisma.$transaction([prisma.class.update({ where: { id: cls.id }, data: { deletedAt: new Date(), isActive: false } }), prisma.classSchedule.updateMany({ where: { classId: cls.id, startsAt: { gte: new Date() } }, data: { status: 'CANCELLED' } })]);
  res.json({ ok: true });
}));
r.post('/classes/:id/schedules', validate({ body: z.object({ days: z.number().int().min(1).max(90).default(28), date: z.coerce.date().optional() }) }), ah(async (req, res) => {
  const cls = await ownClass(req, req.params.id);
  res.json(await generateSchedules(cls, { days: req.body.days, singleDate: req.body.date, from: req.body.date || new Date() }));
}));

// ───────── Schedule (classes + PT) ─────────
r.get('/schedule', ah(async (req, res) => {
  const from = req.query.from ? new Date(req.query.from) : startOfDay();
  const to = req.query.to ? new Date(req.query.to) : addDays(from, 7);
  const [classes, sessions] = await Promise.all([
    prisma.classSchedule.findMany({ where: { class: { trainerId: T(req) }, startsAt: { gte: from, lt: to } }, orderBy: { startsAt: 'asc' }, include: { class: { select: { id: true, name: true, category: true, location: true } }, _count: { select: { waitlist: true } } } }),
    prisma.personalTrainingSession.findMany({ where: { trainerId: T(req), startsAt: { gte: from, lt: to }, status: { in: ['REQUESTED', 'ACCEPTED', 'COMPLETED'] } }, orderBy: { startsAt: 'asc' }, include: { member: { include: { user: { select: { name: true } } } } } }),
  ]);
  res.json({ classes, sessions });
}));

r.get('/schedules/:id', ah(async (req, res) => {
  const s = await ownSchedule(req, req.params.id, {
    bookings: { where: { status: { notIn: ['CANCELLED', 'REJECTED'] } }, include: { member: { include: { user: { select: { name: true, email: true, avatarUrl: true } } } } }, orderBy: { createdAt: 'asc' } },
    waitlist: { include: { member: { include: { user: { select: { name: true } } } } }, orderBy: { position: 'asc' } },
    attendance: true,
  });
  res.json(s);
}));

r.patch('/schedules/:id', validate({ body: z.object({ action: z.enum(['cancel', 'reschedule', 'complete']), startsAt: z.coerce.date().optional(), note: z.string().max(300).optional() }) }), ah(async (req, res) => {
  const s = await ownSchedule(req, req.params.id, { bookings: { where: { status: { in: ['CONFIRMED', 'PENDING'] } }, include: { member: true } } });
  const memberUserIds = s.bookings.map((b) => b.member.userId);
  if (req.body.action === 'cancel') {
    for (const b of s.bookings) await cancelBooking(b, { by: 'trainer' });
    await prisma.classSchedule.update({ where: { id: s.id }, data: { status: 'CANCELLED', note: req.body.note } });
    await notifyMany(memberUserIds, { type: 'CLASS_CANCELLED', gymId: req.gymId, title: `${s.class.name} cancelled`, body: `The session on ${s.startsAt.toLocaleString('en-IN')} was cancelled. ${req.body.note || ''}`.trim(), link: '/member/bookings', channels: ['EMAIL', 'WHATSAPP'] });
  } else if (req.body.action === 'reschedule') {
    if (!req.body.startsAt || req.body.startsAt <= new Date()) throw badRequest('Pick a future start time');
    const endsAt = new Date(req.body.startsAt.getTime() + (s.endsAt - s.startsAt));
    await assertTrainerFree(T(req), req.body.startsAt, endsAt, { excludeClassId: s.classId });
    await prisma.classSchedule.update({ where: { id: s.id }, data: { startsAt: req.body.startsAt, endsAt, note: req.body.note, reminderSentAt: null } });
    await notifyMany(memberUserIds, { type: 'CLASS_RESCHEDULED', gymId: req.gymId, title: `${s.class.name} rescheduled`, body: `New time: ${req.body.startsAt.toLocaleString('en-IN')}. ${req.body.note || ''}`.trim(), link: '/member/bookings', channels: ['EMAIL', 'WHATSAPP'] });
  } else {
    await prisma.classSchedule.update({ where: { id: s.id }, data: { status: 'COMPLETED' } });
    await prisma.classBooking.updateMany({ where: { scheduleId: s.id, status: 'CONFIRMED' }, data: { status: 'NO_SHOW' } });
  }
  res.json(await prisma.classSchedule.findUnique({ where: { id: s.id } }));
}));

r.post('/schedules/:id/attendance', validate({ body: z.object({ memberIds: z.array(z.string()).min(1) }) }), ah(async (req, res) => {
  const s = await ownSchedule(req, req.params.id);
  let marked = 0;
  for (const memberId of req.body.memberIds) {
    const booking = await prisma.classBooking.findUnique({ where: { scheduleId_memberId: { scheduleId: s.id, memberId } } });
    if (!booking || !['CONFIRMED', 'NO_SHOW'].includes(booking.status)) continue;
    await prisma.classBooking.update({ where: { id: booking.id }, data: { status: 'ATTENDED' } });
    if (!(await prisma.attendance.findFirst({ where: { scheduleId: s.id, memberId } }))) {
      await prisma.attendance.create({ data: { gymId: req.gymId, memberId, scheduleId: s.id, method: 'MANUAL' } });
      await recordActivity(memberId, 'CLASS');
    }
    marked++;
  }
  res.json({ marked });
}));

r.patch('/bookings/:id', validate({ body: z.object({ status: z.enum(['CONFIRMED', 'REJECTED']) }) }), ah(async (req, res) => {
  const b = await prisma.classBooking.findFirst({ where: { id: req.params.id, gymId: req.gymId, schedule: { class: { trainerId: T(req) } } }, include: { member: true, schedule: { include: { class: true } } } });
  if (!b) throw notFound('Booking not found');
  if (b.status !== 'PENDING') throw badRequest('Booking is not pending');
  if (req.body.status === 'REJECTED') await cancelBooking(b, { by: 'trainer', status: 'REJECTED' });
  else await prisma.classBooking.update({ where: { id: b.id }, data: { status: 'CONFIRMED' } });
  await notify(b.member.userId, { type: 'BOOKING', gymId: req.gymId, title: `Booking ${req.body.status === 'CONFIRMED' ? 'approved ✅' : 'declined'}`, body: `${b.schedule.class.name} · ${b.schedule.startsAt.toLocaleString('en-IN')}`, link: '/member/bookings' });
  res.json({ ok: true });
}));

r.post('/schedules/:id/announce', validate({ body: z.object({ title: z.string().min(2), body: z.string().min(2) }) }), ah(async (req, res) => {
  const s = await ownSchedule(req, req.params.id, { bookings: { where: { status: { in: ['CONFIRMED', 'PENDING'] } }, include: { member: true } } });
  await prisma.announcement.create({ data: { gymId: req.gymId, authorId: req.user.id, audience: 'CLASS', scheduleId: s.id, title: req.body.title, body: req.body.body } });
  await notifyMany(s.bookings.map((b) => b.member.userId), { type: 'ANNOUNCEMENT', gymId: req.gymId, title: `${s.class.name}: ${req.body.title}`, body: req.body.body, link: '/member/bookings' });
  res.json({ recipients: s.bookings.length });
}));

// ───────── Personal training sessions ─────────
r.get('/sessions', ah(async (req, res) => res.json(await prisma.personalTrainingSession.findMany({ where: { trainerId: T(req), ...(req.query.status ? { status: req.query.status } : {}) }, orderBy: { startsAt: 'desc' }, take: 100, include: { member: { include: { user: { select: { name: true, avatarUrl: true } } } } } }))));
r.patch('/sessions/:id', validate({ body: z.object({ action: z.enum(['accept', 'reject', 'complete', 'cancel']), trainerNotes: z.string().max(1000).optional() }) }), ah(async (req, res) => {
  const s = await prisma.personalTrainingSession.findFirst({ where: { id: req.params.id, trainerId: T(req) }, include: { member: true } });
  if (!s) throw notFound('Session not found');
  const transitions = { accept: ['REQUESTED'], reject: ['REQUESTED'], complete: ['ACCEPTED'], cancel: ['ACCEPTED', 'REQUESTED'] };
  if (!transitions[req.body.action].includes(s.status)) throw badRequest(`Cannot ${req.body.action} a ${s.status.toLowerCase()} session`);
  if (req.body.action === 'accept') await assertTrainerFree(T(req), s.startsAt, s.endsAt, { excludeSessionId: s.id });
  const status = { accept: 'ACCEPTED', reject: 'REJECTED', complete: 'COMPLETED', cancel: 'CANCELLED' }[req.body.action];
  const updated = await prisma.personalTrainingSession.update({ where: { id: s.id }, data: { status, trainerNotes: req.body.trainerNotes ?? s.trainerNotes } });
  if (status === 'COMPLETED') await recordActivity(s.memberId, 'WORKOUT');
  const msg = { ACCEPTED: `Your session on ${s.startsAt.toLocaleString('en-IN')} is confirmed.${s.fee && !s.isPaid ? ' Complete the payment to lock it in.' : ''}`, REJECTED: 'Your trainer could not take this slot. Try another time.', COMPLETED: 'Great work today! Leave a review for your trainer.', CANCELLED: 'Your trainer cancelled this session.' }[status];
  await notify(s.member.userId, { type: 'PT_SESSION', gymId: req.gymId, title: `Training session ${status.toLowerCase()}`, body: msg, link: '/member/bookings', channels: ['EMAIL'] });
  res.json(updated);
}));

// ───────── Members & progress ─────────
r.get('/members', ah(async (req, res) => {
  const members = await prisma.memberProfile.findMany({
    where: { trainerId: T(req), deletedAt: null },
    include: {
      user: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true } },
      measurements: { orderBy: { date: 'desc' }, take: 2 },
      workouts: { where: { status: 'ACTIVE' }, include: { plan: { select: { title: true } } } },
      subscriptions: { where: { status: 'ACTIVE' }, orderBy: { endDate: 'desc' }, take: 1, include: { plan: { select: { name: true } } } },
      _count: { select: { attendance: { where: { checkInAt: { gte: addDays(new Date(), -30) } } }, workoutLogs: { where: { completed: true, date: { gte: addDays(new Date(), -30) } } } } },
    },
    orderBy: { user: { name: 'asc' } },
  });
  res.json(members);
}));

r.get('/members/:id', ah(async (req, res) => {
  const m = await assignedMember(req, req.params.id, {
    user: { select: { id: true, name: true, email: true, phone: true, avatarUrl: true } },
    measurements: { orderBy: { date: 'asc' } },
    photos: { orderBy: { takenAt: 'desc' } },
    workouts: { orderBy: { createdAt: 'desc' }, include: { plan: { select: { id: true, title: true, level: true } } } },
    workoutLogs: { orderBy: { date: 'desc' }, take: 50, include: { workoutExercise: { include: { exercise: { select: { name: true } } } } } },
    attendance: { orderBy: { checkInAt: 'desc' }, take: 60 },
    nutritionPlans: { where: { isActive: true }, include: { meals: true } },
    achievements: { include: { achievement: true } },
  });
  const foodLogs = await prisma.foodLog.findMany({ where: { memberId: m.id, date: { gte: addDays(new Date(), -7) } }, orderBy: { date: 'desc' } });
  res.json({ ...m, foodLogs, attendanceSeries: bucketByDay(m.attendance, 'checkInAt', 30) });
}));

r.patch('/members/:id', validate({ body: z.object({ goal: z.string().optional(), experienceLevel: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(), heightCm: z.number().optional() }) }), ah(async (req, res) => {
  const m = await assignedMember(req, req.params.id);
  res.json(await prisma.memberProfile.update({ where: { id: m.id }, data: req.body }));
}));

const measurementBody = z.object({ date: z.coerce.date().optional(), weightKg: z.number().min(20).max(400), heightCm: z.number().min(80).max(250).optional().nullable(), bodyFatPct: z.number().min(2).max(70).optional().nullable(), chestCm: z.number().optional().nullable(), waistCm: z.number().optional().nullable(), hipsCm: z.number().optional().nullable(), armsCm: z.number().optional().nullable(), thighsCm: z.number().optional().nullable(), targetWeightKg: z.number().optional().nullable(), notes: z.string().optional().nullable() });
export { measurementBody };
r.post('/members/:id/measurements', validate({ body: measurementBody }), ah(async (req, res) => {
  const m = await assignedMember(req, req.params.id);
  const height = req.body.heightCm || m.heightCm;
  const row = await prisma.fitnessMeasurement.create({ data: { ...req.body, memberId: m.id, heightCm: height, bmi: bmi(req.body.weightKg, height) } });
  if (req.body.heightCm) await prisma.memberProfile.update({ where: { id: m.id }, data: { heightCm: req.body.heightCm } });
  await notify(m.userId, { type: 'PROGRESS', gymId: req.gymId, title: 'New measurements recorded', body: `Your trainer logged ${req.body.weightKg} kg${row.bmi ? ` (BMI ${row.bmi})` : ''}.`, link: '/member/progress' });
  res.status(201).json(row);
}));

r.get('/progress', ah(async (req, res) => {
  const members = await prisma.memberProfile.findMany({ where: { trainerId: T(req), deletedAt: null }, include: { user: { select: { name: true, avatarUrl: true } }, measurements: { orderBy: { date: 'asc' } } } });
  const since = addDays(new Date(), -30);
  const out = await Promise.all(members.map(async (m) => {
    const first = m.measurements[0]; const last = m.measurements[m.measurements.length - 1];
    const [workouts, checkins] = await Promise.all([prisma.workoutProgress.count({ where: { memberId: m.id, completed: true, date: { gte: since } } }), prisma.attendance.count({ where: { memberId: m.id, checkInAt: { gte: since } } })]);
    return { id: m.id, name: m.user.name, avatarUrl: m.user.avatarUrl, goal: m.goal, startWeight: first?.weightKg, currentWeight: last?.weightKg, targetWeight: last?.targetWeightKg, change: first && last ? +(last.weightKg - first.weightKg).toFixed(1) : null, bodyFat: last?.bodyFatPct, workouts30: workouts, checkins30: checkins, streak: m.currentStreak, series: m.measurements.map((x) => ({ date: x.date, weight: x.weightKg })) };
  }));
  res.json(out);
}));

// ───────── Exercise library ─────────
const exerciseBody = z.object({ name: z.string().min(2), categoryId: z.string(), targetMuscle: z.string().min(2), secondaryMuscles: z.array(z.string()).default([]), equipment: z.array(z.string()).default([]), difficulty: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).default('BEGINNER'), instructions: z.string().min(5), videoUrl: z.string().url().optional().nullable().or(z.literal('')), imageUrl: z.string().url().optional().nullable().or(z.literal('')), commonMistakes: z.string().optional().nullable(), safetyTips: z.string().optional().nullable() });
r.get('/exercises', ah(async (req, res) => {
  const { q, muscle, categoryId, difficulty, equipment } = req.query;
  res.json(await prisma.exercise.findMany({
    where: {
      deletedAt: null, OR: [{ gymId: null }, { gymId: req.gymId }],
      ...(q ? { name: { contains: q, mode: 'insensitive' } } : {}),
      ...(muscle ? { OR: [{ targetMuscle: { equals: muscle, mode: 'insensitive' } }, { secondaryMuscles: { has: muscle } }] } : {}),
      ...(categoryId ? { categoryId } : {}), ...(difficulty ? { difficulty } : {}), ...(equipment ? { equipment: { has: equipment } } : {}),
    },
    orderBy: { name: 'asc' }, include: { category: { select: { name: true } } },
  }));
}));
r.get('/exercise-categories', ah(async (_req, res) => res.json(await prisma.exerciseCategory.findMany({ orderBy: { name: 'asc' } }))));
r.post('/exercises', validate({ body: exerciseBody }), ah(async (req, res) => res.status(201).json(await prisma.exercise.create({ data: { ...req.body, gymId: req.gymId, createdById: req.user.id } }))));
r.put('/exercises/:id', validate({ body: exerciseBody.partial() }), ah(async (req, res) => {
  const e = await prisma.exercise.findFirst({ where: { id: req.params.id, gymId: req.gymId } });
  if (!e) throw forbidden('Only exercises created in your gym can be edited');
  res.json(await prisma.exercise.update({ where: { id: e.id }, data: req.body }));
}));
r.delete('/exercises/:id', ah(async (req, res) => {
  const e = await prisma.exercise.findFirst({ where: { id: req.params.id, gymId: req.gymId } });
  if (!e) throw forbidden('Only exercises created in your gym can be deleted');
  await prisma.exercise.update({ where: { id: e.id }, data: { deletedAt: new Date() } });
  res.json({ ok: true });
}));

// ───────── Workout plans ─────────
const workoutBody = z.object({
  title: z.string().min(2).max(120), category: z.string().min(2), level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']), type: z.enum(['DAILY', 'WEEKLY', 'MONTHLY', 'CUSTOM']),
  description: z.string().max(2000).optional().nullable(), durationWeeks: z.number().int().min(1).max(52).default(4), sessionMinutes: z.number().int().min(10).max(240).default(60), isTemplate: z.boolean().default(true),
  exercises: z.array(z.object({ exerciseId: z.string(), day: z.number().int().min(1).max(31), order: z.number().int().min(0).default(0), sets: z.number().int().min(1).max(20), reps: z.string().min(1).max(20), weightKg: z.number().min(0).max(500).optional().nullable(), restSec: z.number().int().min(0).max(600).default(60), notes: z.string().max(300).optional().nullable() })).min(1, 'Add at least one exercise'),
});
const planInclude = { exercises: { orderBy: [{ day: 'asc' }, { order: 'asc' }], include: { exercise: { select: { id: true, name: true, targetMuscle: true, imageUrl: true, videoUrl: true, equipment: true } } } }, assignments: { include: { member: { include: { user: { select: { name: true } } } } } } };

async function ownPlan(req, id) {
  const p = await prisma.workoutPlan.findFirst({ where: { id, trainerId: T(req), deletedAt: null } });
  if (!p) throw notFound('Workout plan not found');
  return p;
}
async function validExerciseIds(req, ids) {
  const found = await prisma.exercise.count({ where: { id: { in: [...new Set(ids)] }, deletedAt: null, OR: [{ gymId: null }, { gymId: req.gymId }] } });
  if (found !== new Set(ids).size) throw badRequest('One or more exercises are not in your library');
}

r.get('/workouts', ah(async (req, res) => res.json(await prisma.workoutPlan.findMany({ where: { trainerId: T(req), deletedAt: null, ...(req.query.drafts ? { aiApproved: false } : {}) }, orderBy: { updatedAt: 'desc' }, include: { _count: { select: { exercises: true, assignments: true } } } }))));
r.get('/workouts/:id', ah(async (req, res) => { await ownPlan(req, req.params.id); res.json(await prisma.workoutPlan.findUnique({ where: { id: req.params.id }, include: planInclude })); }));
r.post('/workouts', validate({ body: workoutBody.extend({ isAiGenerated: z.boolean().default(false) }) }), ah(async (req, res) => {
  const { exercises, ...data } = req.body;
  await validExerciseIds(req, exercises.map((e) => e.exerciseId));
  // Plans saved by the trainer are approved; AI output only reaches members after this explicit save.
  const plan = await prisma.workoutPlan.create({ data: { ...data, aiApproved: true, gymId: req.gymId, trainerId: T(req), exercises: { create: exercises } }, include: planInclude });
  res.status(201).json(plan);
}));
r.put('/workouts/:id', validate({ body: workoutBody }), ah(async (req, res) => {
  await ownPlan(req, req.params.id);
  const { exercises, ...data } = req.body;
  await validExerciseIds(req, exercises.map((e) => e.exerciseId));
  // Keep existing exercise rows (and their logged progress) where possible; replace the rest.
  const plan = await prisma.$transaction(async (tx) => {
    const existing = await tx.workoutExercise.findMany({ where: { planId: req.params.id } });
    const keepIds = [];
    for (const e of exercises) {
      const match = existing.find((x) => !keepIds.includes(x.id) && x.exerciseId === e.exerciseId && x.day === e.day);
      if (match) { keepIds.push(match.id); await tx.workoutExercise.update({ where: { id: match.id }, data: e }); } else await tx.workoutExercise.create({ data: { ...e, planId: req.params.id } });
    }
    const created = await tx.workoutExercise.findMany({ where: { planId: req.params.id, id: { notIn: existing.map((x) => x.id) } }, select: { id: true } });
    await tx.workoutExercise.deleteMany({ where: { planId: req.params.id, id: { notIn: [...keepIds, ...created.map((c) => c.id)] } } });
    return tx.workoutPlan.update({ where: { id: req.params.id }, data, include: planInclude });
  });
  res.json(plan);
}));
r.post('/workouts/:id/approve', ah(async (req, res) => {
  const p = await ownPlan(req, req.params.id);
  const plan = await prisma.workoutPlan.update({ where: { id: p.id }, data: { aiApproved: true }, include: planInclude });
  const members = plan.assignments.map((a) => a.member.userId);
  await notifyMany(members, { type: 'WORKOUT', gymId: req.gymId, title: 'Your new workout plan is ready', body: `${plan.title} was reviewed by your trainer.`, link: '/member/workouts' });
  res.json(plan);
}));
r.delete('/workouts/:id', ah(async (req, res) => { await ownPlan(req, req.params.id); await prisma.workoutPlan.update({ where: { id: req.params.id }, data: { deletedAt: new Date() } }); res.json({ ok: true }); }));
r.post('/workouts/:id/assign', validate({ body: z.object({ memberIds: z.array(z.string()).min(1), startDate: z.coerce.date().optional() }) }), ah(async (req, res) => {
  const plan = await ownPlan(req, req.params.id);
  const results = [];
  for (const id of req.body.memberIds) {
    const m = await assignedMember(req, id);
    await prisma.memberWorkout.updateMany({ where: { memberId: m.id, status: 'ACTIVE' }, data: { status: 'COMPLETED', endDate: new Date() } });
    results.push(await prisma.memberWorkout.create({ data: { planId: plan.id, memberId: m.id, assignedById: req.user.id, startDate: req.body.startDate || new Date() } }));
    if (plan.aiApproved) await notify(m.userId, { type: 'WORKOUT', gymId: req.gymId, title: 'New workout plan assigned 💪', body: `${plan.title} – check today's workout.`, link: '/member/workouts', channels: ['WHATSAPP'] });
  }
  res.status(201).json(results);
}));

// AI-assisted drafting – returns a draft for the trainer to edit; nothing is saved here.
r.post('/ai/workout', validate({ body: z.object({ goal: z.string().min(2), level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']), daysPerWeek: z.number().int().min(1).max(6), sessionMinutes: z.number().int().min(20).max(120).default(60), equipment: z.string().optional(), notes: z.string().max(500).optional() }) }), ah(async (req, res) => {
  const { source, plan } = await generateWorkout({ ...req.body, gymId: req.gymId });
  const rows = await resolveExercises(plan.days, { gymId: req.gymId, userId: req.user.id });
  res.json({ source, plan, exercises: rows });
}));
r.post('/ai/nutrition', validate({ body: z.object({ goal: z.string().min(2), weightKg: z.number().min(30).max(250), heightCm: z.number().min(120).max(230), age: z.number().int().min(14).max(90), gender: z.string(), activity: z.enum(['sedentary', 'light', 'moderate', 'active']).default('moderate'), diet: z.string().optional(), notes: z.string().max(500).optional() }) }), ah(async (req, res) => res.json(await generateNutrition(req.body))));

// ───────── Nutrition plans ─────────
const mealBody = z.object({ mealType: z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']), time: z.string().optional().nullable(), foodName: z.string().min(1), quantity: z.string().optional().nullable(), calories: z.number().int().min(0), protein: z.number().min(0).default(0), carbs: z.number().min(0).default(0), fats: z.number().min(0).default(0), order: z.number().int().default(0) });
const nutritionBody = z.object({ title: z.string().min(2), goal: z.string().optional().nullable(), dailyCalories: z.number().int().min(800).max(6000), proteinG: z.number().int().min(0), carbsG: z.number().int().min(0), fatsG: z.number().int().min(0), waterLiters: z.number().min(0).max(10).default(3), notes: z.string().optional().nullable(), memberId: z.string().optional().nullable(), isAiGenerated: z.boolean().default(false), meals: z.array(mealBody).default([]) });
async function ownNutrition(req, id) {
  const p = await prisma.nutritionPlan.findFirst({ where: { id, trainerId: T(req) } });
  if (!p) throw notFound('Nutrition plan not found');
  return p;
}
r.get('/nutrition', ah(async (req, res) => res.json(await prisma.nutritionPlan.findMany({ where: { trainerId: T(req), isActive: true }, orderBy: { updatedAt: 'desc' }, include: { meals: { orderBy: [{ mealType: 'asc' }, { order: 'asc' }] }, member: { include: { user: { select: { name: true } } } } } }))));
r.post('/nutrition', validate({ body: nutritionBody }), ah(async (req, res) => {
  const { meals, memberId, ...data } = req.body;
  let member = null;
  if (memberId) member = await assignedMember(req, memberId);
  if (member) await prisma.nutritionPlan.updateMany({ where: { memberId: member.id, isActive: true }, data: { isActive: false } });
  const plan = await prisma.nutritionPlan.create({ data: { ...data, aiApproved: true, memberId: member?.id || null, gymId: req.gymId, trainerId: T(req), meals: { create: meals } }, include: { meals: true } });
  if (member) await notify(member.userId, { type: 'NUTRITION', gymId: req.gymId, title: 'New meal plan from your trainer 🥗', body: `${plan.title} · ${plan.dailyCalories} kcal/day`, link: '/member/nutrition' });
  res.status(201).json(plan);
}));
r.put('/nutrition/:id', validate({ body: nutritionBody.partial() }), ah(async (req, res) => {
  await ownNutrition(req, req.params.id);
  const { meals, memberId, ...data } = req.body;
  const plan = await prisma.$transaction(async (tx) => {
    if (meals) { await tx.meal.deleteMany({ where: { planId: req.params.id } }); await tx.meal.createMany({ data: meals.map((m) => ({ ...m, planId: req.params.id })) }); }
    return tx.nutritionPlan.update({ where: { id: req.params.id }, data: { ...data, aiApproved: true }, include: { meals: true } });
  });
  res.json(plan);
}));
r.post('/nutrition/:id/assign', validate({ body: z.object({ memberId: z.string() }) }), ah(async (req, res) => {
  const src = await prisma.nutritionPlan.findFirst({ where: { id: req.params.id, trainerId: T(req) }, include: { meals: true } });
  if (!src) throw notFound('Nutrition plan not found');
  const member = await assignedMember(req, req.body.memberId);
  await prisma.nutritionPlan.updateMany({ where: { memberId: member.id, isActive: true }, data: { isActive: false } });
  const { id, createdAt, updatedAt, meals, member: _m, memberId, ...data } = src;
  const plan = await prisma.nutritionPlan.create({ data: { ...data, memberId: member.id, aiApproved: true, isActive: true, meals: { create: meals.map(({ id: _i, planId: _p, ...m }) => m) } } });
  await notify(member.userId, { type: 'NUTRITION', gymId: req.gymId, title: 'New meal plan from your trainer 🥗', body: `${plan.title} · ${plan.dailyCalories} kcal/day`, link: '/member/nutrition' });
  res.status(201).json(plan);
}));
r.delete('/nutrition/:id', ah(async (req, res) => { await ownNutrition(req, req.params.id); await prisma.nutritionPlan.update({ where: { id: req.params.id }, data: { isActive: false } }); res.json({ ok: true }); }));

// ───────── Earnings ─────────
r.get('/earnings', ah(async (req, res) => {
  const tid = T(req);
  const since = new Date(new Date().getFullYear(), new Date().getMonth() - 11, 1);
  const [completed, upcoming, payouts] = await Promise.all([
    prisma.personalTrainingSession.findMany({ where: { trainerId: tid, status: 'COMPLETED', startsAt: { gte: since } }, select: { fee: true, startsAt: true, isPaid: true, member: { select: { user: { select: { name: true } } } } }, orderBy: { startsAt: 'desc' } }),
    prisma.personalTrainingSession.count({ where: { trainerId: tid, status: 'ACCEPTED', startsAt: { gte: new Date() } } }),
    prisma.trainerPayout.findMany({ where: { trainerId: tid }, orderBy: { period: 'desc' } }),
  ]);
  const pct = req.trainer.commissionPct;
  const commissionSeries = bucketByMonth(completed, 'startsAt', { valueFn: (s) => Math.round((s.fee * pct) / 100) });
  const series = commissionSeries.map((c) => ({ ...c, salary: req.trainer.monthlySalary, total: c.value + req.trainer.monthlySalary }));
  const monthCommission = completed.filter((s) => s.startsAt >= startOfMonth()).reduce((s, x) => s + Math.round((x.fee * pct) / 100), 0);
  res.json({
    summary: { completedSessions: completed.length, upcomingSessions: upcoming, totalEarnings: payouts.filter((p) => p.status === 'PAID').reduce((s, p) => s + p.total, 0), pending: req.trainer.monthlySalary + monthCommission, commissionPct: pct, monthlySalary: req.trainer.monthlySalary, monthCommission },
    series, payouts, recentSessions: completed.slice(0, 20),
  });
}));

r.get('/reviews', ah(async (req, res) => res.json(await prisma.review.findMany({ where: { trainerId: T(req) }, orderBy: { createdAt: 'desc' }, include: { author: { select: { name: true, avatarUrl: true } }, class: { select: { name: true } } } }))));

export default r;
