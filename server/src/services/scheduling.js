import { prisma } from '../lib/prisma.js';
import { addDays, atTime, overlaps, toMinutes, startOfDay } from '../lib/utils.js';
import { conflict } from '../lib/errors.js';

/** Expand a class's recurrence into concrete ClassSchedule rows for the next `days` days. */
export async function generateSchedules(cls, { from = new Date(), days = 28, singleDate } = {}) {
  const dates = [];
  if (cls.recurrence === 'NONE') {
    dates.push(singleDate ? new Date(singleDate) : from);
  } else {
    for (let i = 0; i < days; i++) {
      const d = addDays(startOfDay(from), i);
      if (cls.recurrence === 'DAILY') dates.push(d);
      if (cls.recurrence === 'WEEKLY' && (cls.daysOfWeek?.length ? cls.daysOfWeek : [new Date(from).getDay()]).includes(d.getDay())) dates.push(d);
      if (cls.recurrence === 'MONTHLY' && d.getDate() === new Date(singleDate || from).getDate()) dates.push(d);
    }
  }
  const rows = dates
    .map((d) => ({ startsAt: atTime(d, cls.startTime), endsAt: atTime(d, cls.endTime) }))
    .filter((r) => r.endsAt > new Date());
  const conflicts = [];
  let created = 0;
  for (const r of rows) {
    const clash = await findTrainerConflict(cls.trainerId, r.startsAt, r.endsAt, { excludeClassId: cls.id });
    if (clash) { conflicts.push({ startsAt: r.startsAt, reason: clash }); continue; }
    const res = await prisma.classSchedule.createMany({ data: [{ classId: cls.id, gymId: cls.gymId, startsAt: r.startsAt, endsAt: r.endsAt, capacity: cls.maxParticipants }], skipDuplicates: true });
    created += res.count;
  }
  return { created, conflicts };
}

/** Returns a human-readable reason if the trainer is busy/unavailable in the window, else null. */
export async function findTrainerConflict(trainerId, startsAt, endsAt, { excludeClassId, excludeSessionId } = {}) {
  const leave = await prisma.trainerLeave.findFirst({ where: { trainerId, status: 'APPROVED', startDate: { lte: endsAt }, endDate: { gte: startsAt } } });
  if (leave) return 'Trainer is on leave';
  const cls = await prisma.classSchedule.findFirst({
    where: { status: 'SCHEDULED', startsAt: { lt: endsAt }, endsAt: { gt: startsAt }, class: { trainerId, deletedAt: null, ...(excludeClassId ? { id: { not: excludeClassId } } : {}) } },
    include: { class: { select: { name: true } } },
  });
  if (cls) return `Overlaps with class "${cls.class.name}"`;
  const pt = await prisma.personalTrainingSession.findFirst({
    where: { trainerId, status: { in: ['ACCEPTED', 'REQUESTED'] }, startsAt: { lt: endsAt }, endsAt: { gt: startsAt }, ...(excludeSessionId ? { id: { not: excludeSessionId } } : {}) },
  });
  if (pt) return 'Overlaps with a personal training session';
  return null;
}

export async function assertTrainerFree(trainerId, startsAt, endsAt, opts) {
  const reason = await findTrainerConflict(trainerId, startsAt, endsAt, opts);
  if (reason) throw conflict(reason, 'SCHEDULE_CONFLICT');
}

/** Free slots for a trainer on a date, based on weekly availability minus classes, sessions and leave. */
export async function availableSlots(trainerId, date, slotMin = 60) {
  const day = startOfDay(new Date(date));
  const windows = await prisma.trainerAvailability.findMany({ where: { trainerId, dayOfWeek: day.getDay() } });
  const leave = await prisma.trainerLeave.findFirst({ where: { trainerId, status: 'APPROVED', startDate: { lte: addDays(day, 1) }, endDate: { gte: day } } });
  if (leave) return [];
  const busyClasses = await prisma.classSchedule.findMany({ where: { status: 'SCHEDULED', startsAt: { gte: day, lt: addDays(day, 1) }, class: { trainerId } } });
  const busyPt = await prisma.personalTrainingSession.findMany({ where: { trainerId, status: { in: ['ACCEPTED', 'REQUESTED'] }, startsAt: { gte: day, lt: addDays(day, 1) } } });
  const busy = [...busyClasses, ...busyPt].map((b) => [b.startsAt, b.endsAt]);
  const slots = [];
  for (const w of windows) {
    for (let m = toMinutes(w.startTime); m + slotMin <= toMinutes(w.endTime); m += slotMin) {
      const s = new Date(day); s.setMinutes(m);
      const e = new Date(s.getTime() + slotMin * 60000);
      if (s < new Date()) continue;
      if (!busy.some(([bs, be]) => overlaps(s, e, bs, be))) slots.push({ startsAt: s, endsAt: e });
    }
  }
  return slots;
}
