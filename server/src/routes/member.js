import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ah, badRequest, conflict, forbidden, notFound, HttpError } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { authenticate, authorize, requireGym, requireMemberProfile } from '../middleware/auth.js';
import { addDays, startOfDay, endOfDay, dateOnly, bmi } from '../lib/utils.js';
import { bucketByDay } from '../lib/series.js';
import { notify } from '../services/notify.js';
import { createCheckout } from '../services/payments.js';
import { bookClass, cancelBooking, joinWaitlist, activeMembership } from '../services/booking.js';
import { availableSlots, assertTrainerFree } from '../services/scheduling.js';
import { recordActivity } from '../services/gamification.js';
import { generateWorkout, resolveExercises, medicalFlag } from '../services/ai.js';
import { measurementBody } from './trainer.js';

const r = Router();
r.use(authenticate, authorize('MEMBER'), requireGym, requireMemberProfile);
const M = (req) => req.member;

/** Which day of the plan is "today" for an assignment (cycles through the plan's days). */
function planDayFor(assignment, maxDay) {
  const days = Math.floor((startOfDay() - startOfDay(assignment.startDate)) / 864e5);
  return (Math.max(days, 0) % Math.max(maxDay, 1)) + 1;
}

async function activeWorkout(memberId) {
  const a = await prisma.memberWorkout.findFirst({
    where: { memberId, status: 'ACTIVE', plan: { aiApproved: true, deletedAt: null } },
    orderBy: { startDate: 'desc' },
    include: { plan: { include: { trainer: { select: { user: { select: { name: true } } } }, exercises: { orderBy: [{ day: 'asc' }, { order: 'asc' }], include: { exercise: true } } } } },
  });
  if (!a) return null;
  const maxDay = Math.max(...a.plan.exercises.map((e) => e.day), 1);
  const day = planDayFor(a, maxDay);
  const logs = await prisma.workoutProgress.findMany({ where: { memberWorkoutId: a.id, date: dateOnly() } });
  return { ...a, today: { day, exercises: a.plan.exercises.filter((e) => e.day === day).map((e) => ({ ...e, log: logs.find((l) => l.workoutExerciseId === e.id) || null })) } };
}

// ───────── Dashboard ─────────
r.get('/dashboard', ah(async (req, res) => {
  const m = M(req);
  const [membership, profile, workout, bookings, att30, attWeek, logs14, measurements, challenges, badges, leaderboard, nextPt] = await Promise.all([
    activeMembership(m.id, m.gymId),
    prisma.memberProfile.findUnique({ where: { id: m.id }, include: { trainer: { include: { user: { select: { id: true, name: true, avatarUrl: true } }, specializations: { select: { name: true } } } }, gym: { select: { name: true, logoUrl: true } } } }),
    activeWorkout(m.id),
    prisma.classBooking.findMany({ where: { memberId: m.id, status: { in: ['CONFIRMED', 'PENDING'] }, schedule: { startsAt: { gte: new Date() } } }, orderBy: { schedule: { startsAt: 'asc' } }, take: 4, include: { schedule: { include: { class: { select: { name: true, category: true, location: true, coverUrl: true, trainer: { select: { user: { select: { name: true } } } } } } } } } }),
    prisma.attendance.findMany({ where: { memberId: m.id, checkInAt: { gte: addDays(new Date(), -30) } }, select: { checkInAt: true } }),
    prisma.attendance.count({ where: { memberId: m.id, checkInAt: { gte: addDays(startOfDay(), -6) } } }),
    prisma.workoutProgress.findMany({ where: { memberId: m.id, completed: true, date: { gte: addDays(dateOnly(), -13) } }, select: { date: true } }),
    prisma.fitnessMeasurement.findMany({ where: { memberId: m.id }, orderBy: { date: 'asc' } }),
    prisma.challenge.findMany({ where: { gymId: m.gymId, endDate: { gte: new Date() }, startDate: { lte: addDays(new Date(), 7) } }, include: { participants: { where: { memberId: m.id } }, _count: { select: { participants: true } } } }),
    prisma.memberAchievement.findMany({ where: { memberId: m.id }, include: { achievement: true }, orderBy: { earnedAt: 'desc' } }),
    prisma.memberProfile.findMany({ where: { gymId: m.gymId, deletedAt: null }, orderBy: { points: 'desc' }, take: 5, select: { id: true, points: true, currentStreak: true, user: { select: { name: true, avatarUrl: true } } } }),
    prisma.personalTrainingSession.findFirst({ where: { memberId: m.id, status: 'ACCEPTED', startsAt: { gte: new Date() } }, orderBy: { startsAt: 'asc' }, include: { trainer: { include: { user: { select: { name: true } } } } } }),
  ]);
  const checkinDays = bucketByDay(att30, 'checkInAt', 14);
  const workoutDays = bucketByDay(logs14, 'date', 14);
  const first = measurements[0]; const last = measurements[measurements.length - 1];
  res.json({
    profile, membership, workout, upcomingBookings: bookings, nextPt,
    attendance: { last30: att30.length, thisWeek: attWeek },
    streak: { current: profile.currentStreak, longest: profile.longestStreak, points: profile.points },
    weeklyActivity: checkinDays.map((d, i) => ({ label: d.label, checkins: d.value, exercises: workoutDays[i].value })),
    progress: first ? { startWeight: first.weightKg, currentWeight: last.weightKg, targetWeight: last.targetWeightKg, bmi: last.bmi, bodyFat: last.bodyFatPct, series: measurements.map((x) => ({ date: x.date, weight: x.weightKg })) } : null,
    upcomingPayment: membership ? { dueDate: membership.endDate, amount: membership.plan.price, planName: membership.plan.name, daysLeft: Math.ceil((membership.endDate - Date.now()) / 864e5) } : null,
    challenges: challenges.map((c) => ({ ...c, joined: c.participants.length > 0, progress: c.participants[0]?.progress || 0, completed: Boolean(c.participants[0]?.completedAt) })),
    badges, leaderboard,
  });
}));

// ───────── Profile ─────────
r.get('/profile', ah(async (req, res) => res.json(await prisma.memberProfile.findUnique({ where: { id: M(req).id }, include: { user: { select: { name: true, email: true, phone: true, avatarUrl: true } }, gym: { select: { name: true, slug: true, address: true, phone: true } }, branch: true, trainer: { include: { user: { select: { name: true } } } } } }))));
r.put('/profile', validate({ body: z.object({ dateOfBirth: z.coerce.date().optional().nullable(), gender: z.string().optional().nullable(), heightCm: z.number().min(80).max(250).optional().nullable(), goal: z.string().max(200).optional().nullable(), experienceLevel: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).optional(), medicalNotes: z.string().max(1000).optional().nullable(), emergencyContact: z.string().max(100).optional().nullable() }) }), ah(async (req, res) => res.json(await prisma.memberProfile.update({ where: { id: M(req).id }, data: req.body }))));

// ───────── Trainers (own gym) ─────────
r.get('/trainers', ah(async (req, res) => {
  const { q, category, minExp, maxPrice, minRating, day, favorites } = req.query;
  const favIds = (await prisma.favoriteTrainer.findMany({ where: { memberId: M(req).id }, select: { trainerId: true } })).map((f) => f.trainerId);
  const trainers = await prisma.trainerProfile.findMany({
    where: {
      gymId: M(req).gymId, status: 'ACTIVE', deletedAt: null,
      ...(favorites ? { id: { in: favIds } } : {}),
      ...(q ? { user: { name: { contains: q, mode: 'insensitive' } } } : {}),
      ...(category ? { specializations: { some: { slug: category } } } : {}),
      ...(minExp ? { experienceYears: { gte: Number(minExp) } } : {}),
      ...(maxPrice ? { sessionFee: { lte: Number(maxPrice) * 100 } } : {}),
      ...(minRating ? { rating: { gte: Number(minRating) } } : {}),
      ...(day !== undefined && day !== '' ? { availability: { some: { dayOfWeek: Number(day) } } } : {}),
    },
    orderBy: { rating: 'desc' },
    include: { user: { select: { id: true, name: true, avatarUrl: true } }, specializations: { select: { name: true, slug: true } }, branch: { select: { name: true } }, availability: true, _count: { select: { members: true, reviews: true } } },
  });
  res.json(trainers.map((t) => ({ ...t, isFavorite: favIds.includes(t.id), isMyTrainer: t.id === M(req).trainerId })));
}));
r.post('/favorites/:trainerId', ah(async (req, res) => {
  const t = await prisma.trainerProfile.findFirst({ where: { id: req.params.trainerId, gymId: M(req).gymId } });
  if (!t) throw notFound('Trainer not found');
  const key = { memberId_trainerId: { memberId: M(req).id, trainerId: t.id } };
  const exists = await prisma.favoriteTrainer.findUnique({ where: key });
  if (exists) await prisma.favoriteTrainer.delete({ where: key }); else await prisma.favoriteTrainer.create({ data: { memberId: M(req).id, trainerId: t.id } });
  res.json({ favorite: !exists });
}));
r.get('/trainers/:id/slots', ah(async (req, res) => {
  const t = await prisma.trainerProfile.findFirst({ where: { id: req.params.id, gymId: M(req).gymId, status: 'ACTIVE' } });
  if (!t) throw notFound('Trainer not found');
  res.json(await availableSlots(t.id, req.query.date || new Date(), Number(req.query.duration) || 60));
}));

// ───────── Personal training ─────────
r.get('/sessions', ah(async (req, res) => res.json(await prisma.personalTrainingSession.findMany({ where: { memberId: M(req).id }, orderBy: { startsAt: 'desc' }, include: { trainer: { include: { user: { select: { name: true, avatarUrl: true } } } }, payments: { select: { status: true } } } }))));
r.post('/sessions', validate({ body: z.object({ trainerId: z.string(), startsAt: z.coerce.date(), durationMin: z.number().int().min(30).max(120).default(60), type: z.enum(['CONSULTATION', 'TRAINING']), notes: z.string().max(500).optional() }) }), ah(async (req, res) => {
  const t = await prisma.trainerProfile.findFirst({ where: { id: req.body.trainerId, gymId: M(req).gymId, status: 'ACTIVE' } });
  if (!t) throw notFound('Trainer not found');
  if (req.body.startsAt <= new Date()) throw badRequest('Choose a future time');
  const endsAt = new Date(req.body.startsAt.getTime() + req.body.durationMin * 60000);
  const slots = await availableSlots(t.id, req.body.startsAt, req.body.durationMin);
  if (!slots.some((s) => s.startsAt.getTime() === req.body.startsAt.getTime())) throw conflict('That time is not available. Pick one of the open slots.', 'SLOT_UNAVAILABLE');
  await assertTrainerFree(t.id, req.body.startsAt, endsAt);
  const s = await prisma.personalTrainingSession.create({ data: { gymId: M(req).gymId, trainerId: t.id, memberId: M(req).id, type: req.body.type, startsAt: req.body.startsAt, endsAt, notes: req.body.notes, fee: req.body.type === 'CONSULTATION' ? 0 : Math.round((t.sessionFee * req.body.durationMin) / 60) } });
  await notify(t.userId, { type: 'PT_REQUEST', gymId: M(req).gymId, title: `New ${req.body.type === 'CONSULTATION' ? 'consultation' : 'training'} request`, body: `${req.user.name} requested ${req.body.startsAt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}.`, link: '/trainer/schedule', channels: ['EMAIL'] });
  res.status(201).json(s);
}));
r.post('/sessions/:id/pay', ah(async (req, res) => {
  const s = await prisma.personalTrainingSession.findFirst({ where: { id: req.params.id, memberId: M(req).id } });
  if (!s) throw notFound('Session not found');
  if (s.status !== 'ACCEPTED' && s.status !== 'COMPLETED') throw badRequest('You can pay once the trainer accepts the session');
  if (s.isPaid || s.fee === 0) throw badRequest('Nothing to pay for this session');
  res.json(await createCheckout({ kind: 'MEMBERSHIP', purpose: 'PERSONAL_TRAINING', gymId: s.gymId, user: req.user, amount: s.fee, description: 'Personal training session', links: { ptSessionId: s.id } }));
}));
r.post('/sessions/:id/cancel', ah(async (req, res) => {
  const s = await prisma.personalTrainingSession.findFirst({ where: { id: req.params.id, memberId: M(req).id }, include: { trainer: true } });
  if (!s) throw notFound('Session not found');
  if (!['REQUESTED', 'ACCEPTED'].includes(s.status)) throw badRequest('Session cannot be cancelled');
  if (s.status === 'ACCEPTED' && s.startsAt - Date.now() < 12 * 36e5) throw badRequest('Sessions can be cancelled up to 12 hours before start');
  await prisma.personalTrainingSession.update({ where: { id: s.id }, data: { status: 'CANCELLED' } });
  await notify(s.trainer.userId, { type: 'PT_SESSION', gymId: s.gymId, title: 'Session cancelled by member', body: `${req.user.name} cancelled ${s.startsAt.toLocaleString('en-IN')}.`, link: '/trainer/schedule' });
  res.json({ ok: true });
}));

// ───────── Classes & bookings ─────────
r.get('/classes', ah(async (req, res) => {
  const from = req.query.date ? startOfDay(new Date(req.query.date)) : new Date();
  const to = req.query.date ? endOfDay(new Date(req.query.date)) : addDays(from, 7);
  const schedules = await prisma.classSchedule.findMany({
    where: { gymId: M(req).gymId, status: 'SCHEDULED', startsAt: { gte: from, lte: to }, class: { isActive: true, deletedAt: null, ...(req.query.category ? { category: req.query.category } : {}), ...(req.query.trainerId ? { trainerId: req.query.trainerId } : {}) } },
    orderBy: { startsAt: 'asc' },
    include: {
      class: { select: { id: true, name: true, category: true, description: true, difficulty: true, coverUrl: true, videoUrl: true, durationMin: true, fee: true, location: true, equipment: true, instructions: true, cancellationPolicy: true, cancelCutoffHours: true, requiresApproval: true, rating: true, trainer: { select: { id: true, rating: true, user: { select: { name: true, avatarUrl: true } } } } } },
      bookings: { where: { memberId: M(req).id }, select: { id: true, status: true } },
      waitlist: { where: { memberId: M(req).id }, select: { position: true } },
    },
  });
  const categories = await prisma.class.findMany({ where: { gymId: M(req).gymId, isActive: true, deletedAt: null }, distinct: ['category'], select: { category: true } });
  res.json({ items: schedules.map(({ bookings, waitlist, ...s }) => ({ ...s, seatsLeft: Math.max(s.capacity - s.bookedCount, 0), myBooking: bookings.find((b) => !['CANCELLED', 'REJECTED'].includes(b.status)) || null, myWaitlist: waitlist[0] || null })), categories: categories.map((c) => c.category) });
}));
r.post('/classes/:scheduleId/book', ah(async (req, res) => res.status(201).json(await bookClass(M(req), req.user, req.params.scheduleId))));
r.post('/classes/:scheduleId/waitlist', ah(async (req, res) => res.status(201).json(await joinWaitlist(M(req), req.params.scheduleId))));
r.delete('/classes/:scheduleId/waitlist', ah(async (req, res) => { await prisma.classWaitlist.deleteMany({ where: { scheduleId: req.params.scheduleId, memberId: M(req).id } }); res.json({ ok: true }); }));

r.get('/bookings', ah(async (req, res) => {
  const all = await prisma.classBooking.findMany({
    where: { memberId: M(req).id }, orderBy: { schedule: { startsAt: 'desc' } }, take: 100,
    include: { schedule: { include: { class: { select: { id: true, name: true, category: true, location: true, fee: true, cancelCutoffHours: true, cancellationPolicy: true, trainer: { select: { id: true, user: { select: { name: true } } } } } } } }, payments: { select: { id: true, status: true } } },
  });
  const waitlist = await prisma.classWaitlist.findMany({ where: { memberId: M(req).id, schedule: { startsAt: { gte: new Date() } } }, include: { schedule: { include: { class: { select: { name: true } } } } } });
  const now = new Date();
  res.json({ upcoming: all.filter((b) => b.schedule.startsAt >= now && ['CONFIRMED', 'PENDING'].includes(b.status)).reverse(), history: all.filter((b) => b.schedule.startsAt < now || !['CONFIRMED', 'PENDING'].includes(b.status)), waitlist });
}));
r.post('/bookings/:id/cancel', ah(async (req, res) => {
  const b = await prisma.classBooking.findFirst({ where: { id: req.params.id, memberId: M(req).id } });
  if (!b) throw notFound('Booking not found');
  await cancelBooking(b, { by: 'member' });
  res.json({ ok: true });
}));
r.post('/bookings/:id/pay', ah(async (req, res) => {
  const b = await prisma.classBooking.findFirst({ where: { id: req.params.id, memberId: M(req).id, status: 'PENDING' }, include: { schedule: { include: { class: true } } } });
  if (!b || b.schedule.class.fee === 0) throw notFound('No payment pending for this booking');
  res.json(await createCheckout({ kind: 'MEMBERSHIP', purpose: 'CLASS_BOOKING', gymId: b.gymId, user: req.user, amount: b.schedule.class.fee, description: `${b.schedule.class.name} class`, links: { bookingId: b.id } }));
}));

// ───────── Workouts ─────────
r.get('/workouts', ah(async (req, res) => {
  const current = await activeWorkout(M(req).id);
  const all = await prisma.memberWorkout.findMany({ where: { memberId: M(req).id, plan: { aiApproved: true } }, orderBy: { startDate: 'desc' }, include: { plan: { select: { id: true, title: true, level: true, category: true, durationWeeks: true } } } });
  const pendingAi = await prisma.workoutPlan.count({ where: { aiApproved: false, deletedAt: null, assignments: { some: { memberId: M(req).id } } } });
  res.json({ current, assignments: all, pendingAiReview: pendingAi });
}));
r.get('/workouts/history', ah(async (req, res) => {
  const logs = await prisma.workoutProgress.findMany({ where: { memberId: M(req).id }, orderBy: { date: 'desc' }, take: 200, include: { workoutExercise: { include: { exercise: { select: { name: true, targetMuscle: true } } } } } });
  const byDate = Object.values(logs.reduce((acc, l) => {
    const k = l.date.toISOString().slice(0, 10);
    acc[k] = acc[k] || { date: k, exercises: [], completed: 0, volume: 0, duration: 0 };
    acc[k].exercises.push({ name: l.workoutExercise.exercise.name, sets: l.setsDone, reps: l.repsDone, weightKg: l.weightKg, completed: l.completed });
    if (l.completed) acc[k].completed++;
    acc[k].volume += (l.setsDone || 0) * (l.repsDone || 0) * (l.weightKg || 0);
    acc[k].duration += l.durationMin || 0;
    return acc;
  }, {}));
  res.json(byDate);
}));
r.post('/workouts/log', validate({ body: z.object({ workoutExerciseId: z.string(), setsDone: z.number().int().min(0).max(30), repsDone: z.number().int().min(0).max(500).optional().nullable(), weightKg: z.number().min(0).max(500).optional().nullable(), durationMin: z.number().int().min(0).max(300).optional().nullable(), completed: z.boolean(), notes: z.string().max(300).optional() }) }), ah(async (req, res) => {
  const we = await prisma.workoutExercise.findUnique({ where: { id: req.body.workoutExerciseId } });
  if (!we) throw notFound('Exercise not found');
  const assignment = await prisma.memberWorkout.findFirst({ where: { planId: we.planId, memberId: M(req).id, status: 'ACTIVE' } });
  if (!assignment) throw forbidden('This exercise is not part of your active plan');
  const date = dateOnly();
  const hadCompletedToday = await prisma.workoutProgress.count({ where: { memberId: M(req).id, date, completed: true } });
  const log = await prisma.workoutProgress.upsert({
    where: { workoutExerciseId_memberId_date: { workoutExerciseId: we.id, memberId: M(req).id, date } },
    update: req.body,
    create: { ...req.body, memberWorkoutId: assignment.id, memberId: M(req).id, date },
  });
  if (req.body.completed && !hadCompletedToday) await recordActivity(M(req).id, 'WORKOUT');
  res.json(log);
}));

// Member asks the AI for a plan → saved as a draft that their trainer must approve before it appears.
r.post('/ai/workout-request', validate({ body: z.object({ goal: z.string().min(2).max(200), daysPerWeek: z.number().int().min(1).max(6), sessionMinutes: z.number().int().min(20).max(120).default(60), equipment: z.string().optional(), notes: z.string().max(500).optional() }) }), ah(async (req, res) => {
  const m = await prisma.memberProfile.findUnique({ where: { id: M(req).id }, include: { trainer: true } });
  if (!m.trainer) throw badRequest('Ask your gym to assign a trainer first – AI plans are reviewed by your trainer before you start.');
  const { source, plan } = await generateWorkout({ ...req.body, level: m.experienceLevel, gymId: m.gymId });
  const rows = await resolveExercises(plan.days, { gymId: m.gymId, userId: req.user.id });
  const saved = await prisma.workoutPlan.create({
    data: { gymId: m.gymId, trainerId: m.trainer.id, title: `AI draft for ${req.user.name}: ${plan.title}`.slice(0, 120), category: req.body.goal, level: plan.level || m.experienceLevel, type: 'WEEKLY', description: `${plan.summary}\n\nSafety: ${plan.safetyNotes.join(' ')}`, sessionMinutes: plan.sessionMinutes || req.body.sessionMinutes, isTemplate: false, isAiGenerated: true, aiApproved: false, exercises: { create: rows }, assignments: { create: { memberId: m.id, assignedById: req.user.id } } },
  });
  await notify(m.trainer.userId, { type: 'AI_REVIEW', gymId: m.gymId, title: 'AI plan waiting for your review', body: `${req.user.name} generated a workout plan (${req.body.goal}). Review and approve it.`, link: `/trainer/workouts?edit=${saved.id}` });
  res.status(201).json({ source, planId: saved.id, plan, medicalNotice: medicalFlag(`${req.body.goal} ${req.body.notes}`), message: 'Your trainer will review this plan before it shows up in your workouts.' });
}));

// ───────── Nutrition ─────────
r.get('/nutrition', ah(async (req, res) => {
  const date = req.query.date ? dateOnly(new Date(req.query.date)) : dateOnly();
  const [plan, logs, week] = await Promise.all([
    prisma.nutritionPlan.findFirst({ where: { memberId: M(req).id, isActive: true, aiApproved: true }, orderBy: { createdAt: 'desc' }, include: { meals: { orderBy: [{ mealType: 'asc' }, { order: 'asc' }] }, trainer: { select: { user: { select: { name: true } } } } } }),
    prisma.foodLog.findMany({ where: { memberId: M(req).id, date }, orderBy: { createdAt: 'asc' } }),
    prisma.foodLog.findMany({ where: { memberId: M(req).id, date: { gte: addDays(date, -6), lte: date } } }),
  ]);
  const sum = (arr, k) => arr.reduce((s, l) => s + (l[k] || 0), 0);
  const weekly = bucketByDay(week, 'date', 7, (l) => l.calories);
  res.json({ plan, logs, totals: { calories: sum(logs, 'calories'), protein: Math.round(sum(logs, 'protein')), carbs: Math.round(sum(logs, 'carbs')), fats: Math.round(sum(logs, 'fats')), waterMl: sum(logs, 'waterMl') }, weekly });
}));
r.post('/nutrition/log', validate({ body: z.object({ mealType: z.enum(['BREAKFAST', 'LUNCH', 'DINNER', 'SNACK']).optional().nullable(), foodName: z.string().max(120).optional().nullable(), calories: z.number().int().min(0).max(5000).default(0), protein: z.number().min(0).max(500).default(0), carbs: z.number().min(0).max(1000).default(0), fats: z.number().min(0).max(500).default(0), waterMl: z.number().int().min(0).max(5000).default(0), date: z.coerce.date().optional() }) }), ah(async (req, res) => {
  const { date, ...data } = req.body;
  if (!data.foodName && !data.waterMl) throw badRequest('Log a food item or water');
  res.status(201).json(await prisma.foodLog.create({ data: { ...data, memberId: M(req).id, date: dateOnly(date || new Date()) } }));
}));
r.delete('/nutrition/log/:id', ah(async (req, res) => {
  const l = await prisma.foodLog.findFirst({ where: { id: req.params.id, memberId: M(req).id } });
  if (!l) throw notFound('Log not found');
  await prisma.foodLog.delete({ where: { id: l.id } });
  res.json({ ok: true });
}));

// ───────── Progress ─────────
r.get('/progress', ah(async (req, res) => {
  const [measurements, photos, profile] = await Promise.all([
    prisma.fitnessMeasurement.findMany({ where: { memberId: M(req).id }, orderBy: { date: 'asc' } }),
    prisma.progressPhoto.findMany({ where: { memberId: M(req).id }, orderBy: { takenAt: 'desc' } }),
    prisma.memberProfile.findUnique({ where: { id: M(req).id }, select: { heightCm: true, goal: true } }),
  ]);
  res.json({ measurements, photos, profile });
}));
r.post('/progress/measurements', validate({ body: measurementBody }), ah(async (req, res) => {
  const height = req.body.heightCm || M(req).heightCm;
  const row = await prisma.fitnessMeasurement.create({ data: { ...req.body, memberId: M(req).id, heightCm: height, bmi: bmi(req.body.weightKg, height) } });
  if (req.body.heightCm) await prisma.memberProfile.update({ where: { id: M(req).id }, data: { heightCm: req.body.heightCm } });
  res.status(201).json(row);
}));
r.delete('/progress/measurements/:id', ah(async (req, res) => {
  const row = await prisma.fitnessMeasurement.findFirst({ where: { id: req.params.id, memberId: M(req).id } });
  if (!row) throw notFound('Measurement not found');
  await prisma.fitnessMeasurement.delete({ where: { id: row.id } });
  res.json({ ok: true });
}));
r.post('/progress/photos', validate({ body: z.object({ url: z.string().url(), caption: z.string().max(200).optional(), takenAt: z.coerce.date().optional() }) }), ah(async (req, res) => res.status(201).json(await prisma.progressPhoto.create({ data: { ...req.body, memberId: M(req).id } }))));
r.delete('/progress/photos/:id', ah(async (req, res) => {
  const p = await prisma.progressPhoto.findFirst({ where: { id: req.params.id, memberId: M(req).id } });
  if (!p) throw notFound('Photo not found');
  await prisma.progressPhoto.delete({ where: { id: p.id } });
  res.json({ ok: true });
}));

// ───────── Membership & payments ─────────
async function priceQuote(member, planId, couponCode, mode) {
  const plan = await prisma.membershipPlan.findFirst({ where: { id: planId, gymId: member.gymId, isActive: true, deletedAt: null } });
  if (!plan) throw notFound('Plan not found');
  let discount = 0; let coupon = null;
  if (couponCode) {
    coupon = await prisma.coupon.findFirst({ where: { gymId: member.gymId, code: couponCode.toUpperCase().trim(), isActive: true } });
    const now = new Date();
    if (!coupon || coupon.validFrom > now || (coupon.validTo && coupon.validTo < now) || (coupon.maxUses != null && coupon.usedCount >= coupon.maxUses)) throw badRequest('This coupon is invalid or expired');
    discount = coupon.discountType === 'PERCENT' ? Math.round((plan.price * coupon.value) / 100) : Math.min(coupon.value, plan.price);
  }
  let credit = 0; let current = null;
  if (mode === 'upgrade') {
    current = await activeMembership(member.id, member.gymId);
    if (!current) throw badRequest('No active membership to upgrade');
    if (plan.price <= current.plan.price) throw badRequest('Choose a higher plan to upgrade');
    const total = Math.max(1, (current.endDate - current.startDate) / 864e5);
    const left = Math.max(0, (current.endDate - Date.now()) / 864e5);
    credit = Math.round((current.amount * left) / total);
  }
  const amount = Math.max(plan.price - discount - credit, 0);
  return { plan, coupon, discount, credit, amount, current };
}

r.get('/membership', ah(async (req, res) => {
  const [current, history, plans, frozen] = await Promise.all([
    activeMembership(M(req).id, M(req).gymId),
    prisma.memberSubscription.findMany({ where: { memberId: M(req).id }, orderBy: { createdAt: 'desc' }, include: { plan: true } }),
    prisma.membershipPlan.findMany({ where: { gymId: M(req).gymId, isActive: true, deletedAt: null }, orderBy: { price: 'asc' } }),
    prisma.memberSubscription.findFirst({ where: { memberId: M(req).id, status: 'FROZEN' }, include: { plan: true } }),
  ]);
  res.json({ current, frozen, history, plans });
}));
r.post('/membership/quote', validate({ body: z.object({ planId: z.string(), couponCode: z.string().optional(), mode: z.enum(['new', 'renew', 'upgrade']).default('new') }) }), ah(async (req, res) => {
  const q = await priceQuote(M(req), req.body.planId, req.body.couponCode, req.body.mode);
  res.json({ planPrice: q.plan.price, discount: q.discount, credit: q.credit, amount: q.amount, coupon: q.coupon && { code: q.coupon.code, description: q.coupon.description } });
}));
r.post('/membership/checkout', validate({ body: z.object({ planId: z.string(), couponCode: z.string().optional(), mode: z.enum(['new', 'renew', 'upgrade']).default('new') }) }), ah(async (req, res) => {
  const q = await priceQuote(M(req), req.body.planId, req.body.couponCode, req.body.mode);
  if (q.amount === 0) throw badRequest('This plan is fully covered – ask the front desk to activate it');
  // Drop stale unpaid attempts so only one pending membership exists at a time.
  await prisma.memberSubscription.updateMany({ where: { memberId: M(req).id, status: 'PENDING', payments: { none: { status: 'PAID' } } }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
  const sub = await prisma.memberSubscription.create({ data: { gymId: M(req).gymId, memberId: M(req).id, planId: q.plan.id, status: 'PENDING', startDate: new Date(), endDate: addDays(new Date(), q.plan.durationDays), amount: q.amount, couponId: q.coupon?.id } });
  res.json(await createCheckout({
    kind: 'MEMBERSHIP', purpose: 'MEMBERSHIP', gymId: M(req).gymId, user: req.user, amount: q.amount,
    description: `${q.plan.name} membership${req.body.mode === 'upgrade' ? ' (upgrade)' : req.body.mode === 'renew' ? ' (renewal)' : ''}`,
    links: { memberSubscriptionId: sub.id }, meta: req.body.mode === 'upgrade' ? { upgradeFrom: q.current.id } : undefined,
  }));
}));
r.patch('/membership/auto-renew', validate({ body: z.object({ autoRenew: z.boolean() }) }), ah(async (req, res) => {
  const current = await activeMembership(M(req).id, M(req).gymId);
  if (!current) throw notFound('No active membership');
  res.json(await prisma.memberSubscription.update({ where: { id: current.id }, data: { autoRenew: req.body.autoRenew } }));
}));
r.get('/payments', ah(async (req, res) => res.json(await prisma.payment.findMany({ where: { userId: req.user.id, kind: 'MEMBERSHIP' }, orderBy: { createdAt: 'desc' }, include: { invoice: { select: { id: true, number: true } }, refunds: true } }))));

// ───────── Attendance ─────────
r.get('/attendance', ah(async (req, res) => {
  const rows = await prisma.attendance.findMany({ where: { memberId: M(req).id }, orderBy: { checkInAt: 'desc' }, take: 365, include: { schedule: { include: { class: { select: { name: true } } } } } });
  const last28 = rows.filter((r) => r.checkInAt >= addDays(startOfDay(), -27));
  const activeDays = new Set(last28.map((r) => r.checkInAt.toDateString())).size;
  const weeks = [0, 1, 2, 3].map((w) => ({ label: w === 0 ? 'This week' : `${w}w ago`, value: last28.filter((r) => r.checkInAt >= addDays(startOfDay(), -7 * (w + 1) + 1) && r.checkInAt < addDays(startOfDay(), -7 * w + 1)).length })).reverse();
  res.json({ items: rows.slice(0, 60), heatmap: bucketByDay(rows, 'checkInAt', 84), weeks, consistency: Math.round((activeDays / 28) * 100), qrCode: M(req).qrCode, streak: { current: M(req).currentStreak, longest: M(req).longestStreak } });
}));
// Self check-in by scanning the gym's front-desk QR (value: FITCORE-GYM:<gymId>).
r.post('/attendance/check-in', validate({ body: z.object({ code: z.string() }) }), ah(async (req, res) => {
  if (req.body.code !== `FITCORE-GYM:${M(req).gymId}`) throw badRequest('This QR code is not for your gym');
  if (!(await activeMembership(M(req).id, M(req).gymId))) throw new HttpError(402, 'You need an active membership to check in', 'MEMBERSHIP_REQUIRED');
  if (await prisma.attendance.findFirst({ where: { memberId: M(req).id, scheduleId: null, checkInAt: { gte: startOfDay() } } })) throw conflict('You already checked in today');
  const a = await prisma.attendance.create({ data: { gymId: M(req).gymId, memberId: M(req).id, method: 'QR' } });
  await recordActivity(M(req).id, 'CHECKIN');
  res.status(201).json(a);
}));
// Check in to a booked class (QR shown by the trainer: FITCORE-CLASS:<scheduleId>).
r.post('/attendance/class-check-in', validate({ body: z.object({ code: z.string().startsWith('FITCORE-CLASS:') }) }), ah(async (req, res) => {
  const scheduleId = req.body.code.split(':')[1];
  const b = await prisma.classBooking.findFirst({ where: { scheduleId, memberId: M(req).id, status: 'CONFIRMED' }, include: { schedule: true } });
  if (!b) throw notFound('No confirmed booking for this class');
  const minutes = (b.schedule.startsAt - Date.now()) / 60000;
  if (minutes > 30 || Date.now() > b.schedule.endsAt.getTime()) throw badRequest('Class check-in opens 30 minutes before start');
  await prisma.classBooking.update({ where: { id: b.id }, data: { status: 'ATTENDED' } });
  const a = await prisma.attendance.create({ data: { gymId: M(req).gymId, memberId: M(req).id, scheduleId, method: 'QR' } });
  await recordActivity(M(req).id, 'CLASS');
  res.status(201).json(a);
}));

// ───────── Gamification ─────────
r.get('/leaderboard', ah(async (req, res) => res.json(await prisma.memberProfile.findMany({ where: { gymId: M(req).gymId, deletedAt: null }, orderBy: { points: 'desc' }, take: 20, select: { id: true, points: true, currentStreak: true, user: { select: { name: true, avatarUrl: true } } } }))));
r.get('/achievements', ah(async (req, res) => {
  const [all, mine] = await Promise.all([prisma.achievement.findMany({ orderBy: { points: 'asc' } }), prisma.memberAchievement.findMany({ where: { memberId: M(req).id } })]);
  res.json(all.map((a) => ({ ...a, earnedAt: mine.find((m) => m.achievementId === a.id)?.earnedAt || null })));
}));
r.post('/challenges/:id/join', ah(async (req, res) => {
  const c = await prisma.challenge.findFirst({ where: { id: req.params.id, gymId: M(req).gymId, endDate: { gte: new Date() } } });
  if (!c) throw notFound('Challenge not found');
  res.status(201).json(await prisma.challengeParticipant.upsert({ where: { challengeId_memberId: { challengeId: c.id, memberId: M(req).id } }, update: {}, create: { challengeId: c.id, memberId: M(req).id } }));
}));

// ───────── Reviews ─────────
r.post('/reviews', validate({ body: z.object({ trainerId: z.string().optional(), classId: z.string().optional(), rating: z.number().int().min(1).max(5), comment: z.string().max(1000).optional() }) }), ah(async (req, res) => {
  const { trainerId, classId } = req.body;
  if (trainerId) {
    const ok = await prisma.personalTrainingSession.count({ where: { trainerId, memberId: M(req).id, status: 'COMPLETED' } }) || await prisma.classBooking.count({ where: { memberId: M(req).id, status: 'ATTENDED', schedule: { class: { trainerId } } } }) || M(req).trainerId === trainerId;
    if (!ok) throw forbidden('You can review trainers you have trained with');
  }
  if (classId && !(await prisma.classBooking.count({ where: { memberId: M(req).id, status: 'ATTENDED', schedule: { classId } } }))) throw forbidden('You can review classes you have attended');
  const review = await prisma.review.create({ data: { gymId: M(req).gymId, authorId: req.user.id, trainerId, classId, rating: req.body.rating, comment: req.body.comment } });
  // Keep denormalised averages in sync.
  if (trainerId) { const a = await prisma.review.aggregate({ where: { trainerId }, _avg: { rating: true }, _count: true }); await prisma.trainerProfile.update({ where: { id: trainerId }, data: { rating: +(a._avg.rating || 0).toFixed(1), reviewCount: a._count } }); }
  if (classId) { const a = await prisma.review.aggregate({ where: { classId }, _avg: { rating: true }, _count: true }); await prisma.class.update({ where: { id: classId }, data: { rating: +(a._avg.rating || 0).toFixed(1), reviewCount: a._count } }); }
  if (!trainerId && !classId) { const a = await prisma.review.aggregate({ where: { gymId: M(req).gymId, trainerId: null, classId: null }, _avg: { rating: true }, _count: true }); await prisma.gym.update({ where: { id: M(req).gymId }, data: { rating: +(a._avg.rating || 0).toFixed(1), reviewCount: a._count } }); }
  res.status(201).json(review);
}));

export default r;
