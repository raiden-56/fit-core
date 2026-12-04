// Scheduled automation. Every job is idempotent (it marks what it already sent), so it is safe to
// run on multiple instances or trigger manually from the super admin panel.
import cron from 'node-cron';
import { prisma } from '../lib/prisma.js';
import { notify } from '../services/notify.js';
import { addDays, startOfDay } from '../lib/utils.js';
import { generateSchedules } from '../services/scheduling.js';
import { cancelBooking } from '../services/booking.js';

const fmt = (d) => d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

export async function classReminders() {
  const soon = await prisma.classSchedule.findMany({
    where: { status: 'SCHEDULED', reminderSentAt: null, startsAt: { gte: new Date(), lte: new Date(Date.now() + 2 * 3600e3) } },
    include: { class: true, bookings: { where: { status: 'CONFIRMED' }, include: { member: true } } },
  });
  let sent = 0;
  for (const s of soon) {
    for (const b of s.bookings) {
      await notify(b.member.userId, { type: 'CLASS_REMINDER', gymId: s.gymId, title: `Reminder: ${s.class.name} at ${s.startsAt.toLocaleTimeString('en-IN', { timeStyle: 'short' })}`, body: `${s.class.location ? `Location: ${s.class.location}. ` : ''}Show your QR at check-in.`, link: '/member/bookings', channels: ['WHATSAPP'] });
      sent++;
    }
    await prisma.classSchedule.update({ where: { id: s.id }, data: { reminderSentAt: new Date() } });
  }
  const pts = await prisma.personalTrainingSession.findMany({ where: { status: 'ACCEPTED', reminderSentAt: null, startsAt: { gte: new Date(), lte: new Date(Date.now() + 3 * 3600e3) } }, include: { member: true, trainer: true } });
  for (const p of pts) {
    await notify(p.member.userId, { type: 'PT_REMINDER', gymId: p.gymId, title: 'Training session soon', body: `Your session starts at ${fmt(p.startsAt)}.`, link: '/member/bookings', channels: ['WHATSAPP'] });
    await notify(p.trainer.userId, { type: 'PT_REMINDER', gymId: p.gymId, title: 'PT session soon', body: `Session at ${fmt(p.startsAt)}.`, link: '/trainer/schedule' });
    await prisma.personalTrainingSession.update({ where: { id: p.id }, data: { reminderSentAt: new Date() } });
    sent++;
  }
  return sent;
}

export async function membershipExpiry() {
  const now = new Date();
  // Expire memberships whose end date passed.
  const expired = await prisma.memberSubscription.updateMany({ where: { status: 'ACTIVE', endDate: { lt: now } }, data: { status: 'EXPIRED' } });
  // Remind members 7 days before expiry (once per subscription).
  const expiring = await prisma.memberSubscription.findMany({ where: { status: 'ACTIVE', reminderSentAt: null, endDate: { gte: now, lte: addDays(now, 7) } }, include: { member: true, plan: true, gym: { select: { name: true } } } });
  for (const s of expiring) {
    const days = Math.ceil((s.endDate - now) / 864e5);
    await notify(s.member.userId, { type: 'MEMBERSHIP_EXPIRY', gymId: s.gymId, title: `Your membership expires in ${days} day${days === 1 ? '' : 's'}`, body: `Renew your ${s.plan.name} plan at ${s.gym.name} to keep training without a break.`, link: '/member/membership', channels: ['EMAIL', 'WHATSAPP'], template: 'MEMBERSHIP_EXPIRY', vars: { days, plan: s.plan.name, gym: s.gym.name } });
    await prisma.memberSubscription.update({ where: { id: s.id }, data: { reminderSentAt: now } });
  }
  // SaaS: expire gym subscriptions and warn owners 5 days ahead.
  const gymExpired = await prisma.gymSubscription.updateMany({ where: { status: { in: ['ACTIVE', 'TRIALING'] }, endDate: { lt: now } }, data: { status: 'EXPIRED' } });
  const gymSoon = await prisma.gymSubscription.findMany({ where: { status: { in: ['ACTIVE', 'TRIALING'] }, endDate: { gte: now, lte: addDays(now, 5) } }, include: { gym: true, plan: true } });
  for (const g of gymSoon) {
    const already = await prisma.notification.findFirst({ where: { userId: g.gym.ownerId, type: 'SAAS_EXPIRY', createdAt: { gte: addDays(now, -5) } } });
    if (already) continue;
    await notify(g.gym.ownerId, { type: 'SAAS_EXPIRY', gymId: g.gymId, title: `FITCORE ${g.plan.name} ${g.status === 'TRIALING' ? 'trial' : 'plan'} ends soon`, body: `Your subscription ends on ${g.endDate.toDateString()}. Renew to keep your dashboard active.`, link: '/admin/settings?tab=billing', channels: ['EMAIL'] });
  }
  return { expired: expired.count, reminded: expiring.length, gymExpired: gymExpired.count };
}

export async function staleCheckouts() {
  // Release class seats held by unpaid bookings for more than 30 minutes and mark old orders failed.
  const cutoff = new Date(Date.now() - 30 * 60000);
  const stale = await prisma.classBooking.findMany({ where: { status: 'PENDING', createdAt: { lt: cutoff }, payments: { some: { status: 'CREATED' } } } });
  for (const b of stale) await cancelBooking(b, { by: 'system' }).catch(() => {});
  const failed = await prisma.payment.updateMany({ where: { status: 'CREATED', createdAt: { lt: new Date(Date.now() - 24 * 3600e3) } }, data: { status: 'FAILED', failureReason: 'Checkout abandoned' } });
  return { releasedSeats: stale.length, abandoned: failed.count };
}

export async function inactiveFollowUps() {
  const twoWeeks = addDays(new Date(), -14);
  const members = await prisma.memberProfile.findMany({
    where: { deletedAt: null, lastActiveDate: { lt: twoWeeks }, subscriptions: { some: { status: 'ACTIVE' } } },
    include: { user: { select: { name: true } } },
  });
  let sent = 0;
  for (const m of members) {
    const recent = await prisma.notification.findFirst({ where: { userId: m.userId, type: 'INACTIVE_FOLLOWUP', createdAt: { gte: addDays(new Date(), -7) } } });
    if (recent) continue;
    await notify(m.userId, { type: 'INACTIVE_FOLLOWUP', gymId: m.gymId, title: `We miss you, ${m.user.name.split(' ')[0]}! 👋`, body: 'It has been a while. Book a class this week and get your streak going again.', link: '/member/classes', channels: ['WHATSAPP'] });
    sent++;
  }
  return sent;
}

export async function birthdays() {
  const today = new Date();
  const members = await prisma.$queryRaw`SELECT "userId", "gymId" FROM "MemberProfile" WHERE "deletedAt" IS NULL AND "dateOfBirth" IS NOT NULL AND EXTRACT(MONTH FROM "dateOfBirth") = ${today.getMonth() + 1} AND EXTRACT(DAY FROM "dateOfBirth") = ${today.getDate()}`;
  let sent = 0;
  for (const m of members) {
    const already = await prisma.notification.findFirst({ where: { userId: m.userId, type: 'BIRTHDAY', createdAt: { gte: startOfDay() } } });
    if (already) continue;
    await notify(m.userId, { type: 'BIRTHDAY', gymId: m.gymId, title: 'Happy birthday! 🎂', body: 'Wishing you a strong and healthy year ahead from all of us at your gym.', channels: ['WHATSAPP'] });
    sent++;
  }
  return sent;
}

export async function leadFollowUps() {
  const due = await prisma.lead.findMany({ where: { followUpAt: { lte: new Date() }, status: { in: ['NEW', 'CONTACTED', 'TRIAL'] } } });
  for (const l of due) {
    const admins = await prisma.user.findMany({ where: { gymId: l.gymId, role: 'GYM_ADMIN' }, select: { id: true } });
    for (const a of admins) await notify(a.id, { type: 'LEAD_FOLLOWUP', gymId: l.gymId, title: `Follow up with ${l.name}`, body: `${l.phone || l.email || ''} · ${l.status.toLowerCase()} lead${l.interest ? ` interested in ${l.interest}` : ''}`, link: '/admin/members?tab=leads' });
    await prisma.lead.update({ where: { id: l.id }, data: { followUpAt: null } });
  }
  return due.length;
}

export async function maintenanceReminders() {
  const due = await prisma.equipment.findMany({ where: { deletedAt: null, nextMaintenanceAt: { lte: addDays(new Date(), 3) }, status: { not: 'MAINTENANCE' } } });
  let sent = 0;
  for (const e of due) {
    const admins = await prisma.user.findMany({ where: { gymId: e.gymId, role: 'GYM_ADMIN' }, select: { id: true } });
    const already = await prisma.notification.findFirst({ where: { type: 'MAINTENANCE', body: { contains: e.id }, createdAt: { gte: addDays(new Date(), -3) } } });
    if (already) continue;
    for (const a of admins) await notify(a.id, { type: 'MAINTENANCE', gymId: e.gymId, title: `Maintenance due: ${e.name}`, body: `Scheduled for ${e.nextMaintenanceAt.toDateString()} (ref ${e.id})`, link: '/admin/settings?tab=equipment' });
    sent++;
  }
  return sent;
}

export async function topUpSchedules() {
  const classes = await prisma.class.findMany({ where: { isActive: true, deletedAt: null, recurrence: { not: 'NONE' } } });
  let created = 0;
  for (const c of classes) created += (await generateSchedules(c, { days: 28 })).created;
  return created;
}

async function audienceUsers(c) {
  const now = new Date();
  const base = { gymId: c.gymId, deletedAt: null };
  if (c.audience === 'EXPIRING') return prisma.memberProfile.findMany({ where: { ...base, subscriptions: { some: { status: 'ACTIVE', endDate: { gte: now, lte: addDays(now, 14) } } } }, select: { userId: true } });
  if (c.audience === 'EXPIRED') return prisma.memberProfile.findMany({ where: { ...base, subscriptions: { none: { status: { in: ['ACTIVE', 'FROZEN'] } } } }, select: { userId: true } });
  if (c.audience === 'INACTIVE') return prisma.memberProfile.findMany({ where: { ...base, OR: [{ lastActiveDate: null }, { lastActiveDate: { lt: addDays(now, -14) } }] }, select: { userId: true } });
  return prisma.memberProfile.findMany({ where: base, select: { userId: true } });
}

export async function sendCampaign(c) {
  const users = await audienceUsers(c);
  const channels = c.channel === 'IN_APP' ? [] : [c.channel];
  for (const u of users) await notify(u.userId, { type: 'CAMPAIGN', gymId: c.gymId, title: c.subject || c.name, body: c.message, link: '/member/membership', channels });
  await prisma.campaign.update({ where: { id: c.id }, data: { status: 'SENT', sentAt: new Date(), sentCount: users.length } });
  return { sent: users.length, channel: c.channel };
}

export async function scheduledCampaigns() {
  const due = await prisma.campaign.findMany({ where: { status: 'SCHEDULED', scheduledAt: { lte: new Date() } } });
  for (const c of due) await sendCampaign(c);
  return due.length;
}

export async function runAllJobs() {
  const out = {};
  for (const [name, fn] of Object.entries({ classReminders, membershipExpiry, staleCheckouts, inactiveFollowUps, birthdays, leadFollowUps, maintenanceReminders, scheduledCampaigns, topUpSchedules })) {
    try { out[name] = await fn(); } catch (e) { out[name] = `error: ${e.message}`; console.error(`[cron:${name}]`, e); }
  }
  return out;
}

export function startCron() {
  const safe = (name, fn) => async () => { try { await fn(); } catch (e) { console.error(`[cron:${name}]`, e.message); } };
  cron.schedule('*/10 * * * *', safe('classReminders', classReminders));
  cron.schedule('*/15 * * * *', safe('staleCheckouts', staleCheckouts));
  cron.schedule('*/5 * * * *', safe('scheduledCampaigns', scheduledCampaigns));
  cron.schedule('0 9 * * *', safe('daily', async () => { await membershipExpiry(); await inactiveFollowUps(); await birthdays(); await maintenanceReminders(); }), { timezone: 'Asia/Kolkata' });
  cron.schedule('0 * * * *', safe('leadFollowUps', leadFollowUps));
  cron.schedule('30 2 * * *', safe('topUpSchedules', topUpSchedules), { timezone: 'Asia/Kolkata' });
  console.log('⏱  Automation jobs scheduled');
}
