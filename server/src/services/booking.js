import { prisma } from '../lib/prisma.js';
import { badRequest, conflict, notFound, HttpError } from '../lib/errors.js';
import { notify } from './notify.js';
import { createCheckout, refundPayment } from './payments.js';
import { emitToGym } from '../lib/socket.js';

export async function activeMembership(memberId, gymId) {
  return prisma.memberSubscription.findFirst({
    where: { memberId, gymId, status: 'ACTIVE', startDate: { lte: new Date() }, endDate: { gte: new Date() } },
    include: { plan: true }, orderBy: { endDate: 'desc' },
  });
}

/**
 * Book a class seat. Seat allocation is a single atomic UPDATE guarded by
 * "bookedCount" < "capacity", so concurrent requests can never overbook.
 */
export async function bookClass(member, user, scheduleId) {
  const schedule = await prisma.classSchedule.findFirst({ where: { id: scheduleId, gymId: member.gymId }, include: { class: true } });
  if (!schedule) throw notFound('Class session not found');
  if (schedule.status !== 'SCHEDULED') throw badRequest('This session is not open for booking');
  if (schedule.startsAt <= new Date()) throw badRequest('This session has already started');

  const membership = await activeMembership(member.id, member.gymId);
  if (!membership) throw new HttpError(402, 'You need an active membership to book classes', 'MEMBERSHIP_REQUIRED');
  if (membership.plan.sessionLimit != null && membership.sessionsUsed >= membership.plan.sessionLimit) {
    throw new HttpError(402, `You've used all ${membership.plan.sessionLimit} sessions on your plan. Renew or upgrade to keep booking.`, 'SESSION_LIMIT');
  }

  const existing = await prisma.classBooking.findUnique({ where: { scheduleId_memberId: { scheduleId, memberId: member.id } } });
  if (existing && !['CANCELLED', 'REJECTED'].includes(existing.status)) throw conflict('You already booked this session', 'ALREADY_BOOKED');

  const clash = await prisma.classBooking.findFirst({
    where: { memberId: member.id, status: { in: ['CONFIRMED', 'PENDING'] }, schedule: { startsAt: { lt: schedule.endsAt }, endsAt: { gt: schedule.startsAt } } },
    include: { schedule: { include: { class: { select: { name: true } } } } },
  });
  if (clash) throw conflict(`You're already booked for "${clash.schedule.class.name}" at that time`, 'SCHEDULE_CONFLICT');

  const needsPayment = schedule.class.fee > 0;
  const status = needsPayment || schedule.class.requiresApproval ? 'PENDING' : 'CONFIRMED';

  const booking = await prisma.$transaction(async (tx) => {
    const seat = await tx.$executeRaw`UPDATE "ClassSchedule" SET "bookedCount" = "bookedCount" + 1 WHERE "id" = ${scheduleId} AND "bookedCount" < "capacity"`;
    if (seat === 0) throw conflict('This class is full. Join the waiting list to get notified when a seat opens.', 'CLASS_FULL');
    const b = existing
      ? await tx.classBooking.update({ where: { id: existing.id }, data: { status, cancelledAt: null } })
      : await tx.classBooking.create({ data: { scheduleId, memberId: member.id, gymId: member.gymId, status } });
    await tx.classWaitlist.deleteMany({ where: { scheduleId, memberId: member.id } });
    if (membership.plan.sessionLimit != null) await tx.memberSubscription.update({ where: { id: membership.id }, data: { sessionsUsed: { increment: 1 } } });
    return b;
  });

  emitToGym(member.gymId, 'schedule:update', { scheduleId });
  let checkout = null;
  if (needsPayment) {
    checkout = await createCheckout({ kind: 'MEMBERSHIP', purpose: 'CLASS_BOOKING', gymId: member.gymId, user, amount: schedule.class.fee, description: `${schedule.class.name} class`, links: { bookingId: booking.id } });
  } else {
    await notify(user.id, {
      type: 'BOOKING', gymId: member.gymId,
      title: status === 'CONFIRMED' ? 'Booking confirmed ✅' : 'Booking requested',
      body: `${schedule.class.name} · ${schedule.startsAt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}${status === 'PENDING' ? ' – waiting for trainer approval' : ''}`,
      link: '/member/bookings', channels: status === 'CONFIRMED' ? ['EMAIL'] : [],
    });
  }
  if (schedule.class.requiresApproval) {
    const trainer = await prisma.trainerProfile.findUnique({ where: { id: schedule.class.trainerId } });
    await notify(trainer.userId, { type: 'BOOKING_REQUEST', gymId: member.gymId, title: 'New booking request', body: `${user.name} requested ${schedule.class.name}.`, link: '/trainer/classes' });
  }
  return { booking, checkout };
}

/** Cancel/reject a booking, release the seat, refund if eligible and promote the waiting list. */
export async function cancelBooking(booking, { by = 'member', status = 'CANCELLED' } = {}) {
  const b = await prisma.classBooking.findUnique({ where: { id: booking.id }, include: { schedule: { include: { class: true } }, payments: { where: { status: 'PAID' } } } });
  if (!['CONFIRMED', 'PENDING'].includes(b.status)) throw badRequest('This booking cannot be cancelled');
  const hoursLeft = (b.schedule.startsAt - Date.now()) / 36e5;
  if (by === 'member' && hoursLeft < b.schedule.class.cancelCutoffHours) {
    throw badRequest(`Cancellations close ${b.schedule.class.cancelCutoffHours}h before class. ${b.schedule.class.cancellationPolicy || ''}`.trim());
  }
  await prisma.$transaction(async (tx) => {
    await tx.classBooking.update({ where: { id: b.id }, data: { status, cancelledAt: new Date() } });
    await tx.$executeRaw`UPDATE "ClassSchedule" SET "bookedCount" = GREATEST("bookedCount" - 1, 0) WHERE "id" = ${b.scheduleId}`;
  });
  // Paid bookings cancelled within policy (or by the gym) are refunded automatically.
  for (const p of b.payments) {
    try { await refundPayment(p.id, { reason: `Booking ${status.toLowerCase()} (${by})` }); } catch (e) { console.error('auto-refund failed', e.message); }
  }
  emitToGym(b.gymId, 'schedule:update', { scheduleId: b.scheduleId });
  await promoteWaitlist(b.scheduleId);
}

export async function promoteWaitlist(scheduleId) {
  const schedule = await prisma.classSchedule.findUnique({ where: { id: scheduleId }, include: { class: true } });
  if (!schedule || schedule.bookedCount >= schedule.capacity || schedule.startsAt <= new Date()) return;
  const next = await prisma.classWaitlist.findFirst({ where: { scheduleId, notifiedAt: null }, orderBy: { position: 'asc' }, include: { member: { include: { user: true } } } });
  if (!next) return;
  const when = schedule.startsAt.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
  if (schedule.class.fee === 0 && !schedule.class.requiresApproval) {
    try {
      await bookClass(next.member, next.member.user, scheduleId);
      await notify(next.member.userId, { type: 'WAITLIST', gymId: schedule.gymId, title: 'You got a seat! 🎉', body: `A spot opened in ${schedule.class.name} (${when}) and we booked it for you.`, link: '/member/bookings', channels: ['EMAIL', 'WHATSAPP'] });
      return;
    } catch { /* fall through to notification */ }
  }
  await prisma.classWaitlist.update({ where: { id: next.id }, data: { notifiedAt: new Date() } });
  await notify(next.member.userId, { type: 'WAITLIST', gymId: schedule.gymId, title: 'A seat is available', body: `A spot opened in ${schedule.class.name} (${when}). Book now before it's gone.`, link: '/member/classes', channels: ['EMAIL', 'WHATSAPP'] });
}

export async function joinWaitlist(member, scheduleId) {
  const schedule = await prisma.classSchedule.findFirst({ where: { id: scheduleId, gymId: member.gymId, status: 'SCHEDULED', startsAt: { gt: new Date() } } });
  if (!schedule) throw notFound('Class session not found');
  if (schedule.bookedCount < schedule.capacity) throw badRequest('Seats are still available – book directly');
  if (!(await activeMembership(member.id, member.gymId))) throw new HttpError(402, 'You need an active membership', 'MEMBERSHIP_REQUIRED');
  const count = await prisma.classWaitlist.count({ where: { scheduleId } });
  return prisma.classWaitlist.upsert({ where: { scheduleId_memberId: { scheduleId, memberId: member.id } }, update: {}, create: { scheduleId, memberId: member.id, position: count + 1 } });
}
