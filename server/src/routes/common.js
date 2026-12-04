// Routes shared by every signed-in role: notifications, messaging, uploads, support, AI chat, calendar.
import { Router } from 'express';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma.js';
import { ah, badRequest, forbidden, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { uploader, uploadToCloudinary } from '../services/uploads.js';
import { emitToUser } from '../lib/socket.js';
import { notify, notifyMany } from '../services/notify.js';
import { chat } from '../services/ai.js';
import { addDays } from '../lib/utils.js';
import { env } from '../config/env.js';

const r = Router();
r.use(authenticate);

// ───────── Notifications ─────────
r.get('/notifications', ah(async (req, res) => {
  const where = { userId: req.user.id, ...(req.query.unread ? { readAt: null } : {}) };
  const [items, unread] = await Promise.all([prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take: Number(req.query.limit) || 50 }), prisma.notification.count({ where: { userId: req.user.id, readAt: null } })]);
  res.json({ items, unread });
}));
r.post('/notifications/read-all', ah(async (req, res) => { await prisma.notification.updateMany({ where: { userId: req.user.id, readAt: null }, data: { readAt: new Date() } }); res.json({ ok: true }); }));
r.post('/notifications/:id/read', ah(async (req, res) => { await prisma.notification.updateMany({ where: { id: req.params.id, userId: req.user.id }, data: { readAt: new Date() } }); res.json({ ok: true }); }));
r.delete('/notifications/:id', ah(async (req, res) => { await prisma.notification.deleteMany({ where: { id: req.params.id, userId: req.user.id } }); res.json({ ok: true }); }));

// ───────── Messaging ─────────
// Who may talk to whom: members ↔ their trainer and gym admins; trainers ↔ assigned members and admins;
// admins ↔ anyone in their gym. Super admins can message gym admins.
async function allowedContacts(user) {
  const sel = { id: true, name: true, avatarUrl: true, role: true };
  if (user.role === 'SUPER_ADMIN') return prisma.user.findMany({ where: { role: 'GYM_ADMIN', deletedAt: null }, select: sel });
  if (!user.gymId) return [];
  const admins = await prisma.user.findMany({ where: { gymId: user.gymId, role: 'GYM_ADMIN', deletedAt: null, id: { not: user.id } }, select: sel });
  if (user.role === 'GYM_ADMIN') {
    const people = await prisma.user.findMany({ where: { gymId: user.gymId, role: { in: ['TRAINER', 'MEMBER'] }, deletedAt: null, status: 'ACTIVE' }, select: sel, orderBy: { name: 'asc' } });
    return [...admins, ...people];
  }
  if (user.role === 'TRAINER') {
    const t = await prisma.trainerProfile.findUnique({ where: { userId: user.id } });
    const members = await prisma.user.findMany({ where: { memberProfile: { trainerId: t?.id, deletedAt: null } }, select: sel, orderBy: { name: 'asc' } });
    return [...members, ...admins];
  }
  const m = await prisma.memberProfile.findUnique({ where: { userId: user.id }, include: { trainer: { include: { user: { select: sel } } } } });
  return [...(m?.trainer ? [m.trainer.user] : []), ...admins];
}

r.get('/messages/contacts', ah(async (req, res) => res.json(await allowedContacts(req.user))));

r.get('/messages/threads', ah(async (req, res) => {
  const msgs = await prisma.message.findMany({ where: { OR: [{ senderId: req.user.id }, { receiverId: req.user.id }] }, orderBy: { createdAt: 'desc' }, take: 500, include: { sender: { select: { id: true, name: true, avatarUrl: true, role: true } }, receiver: { select: { id: true, name: true, avatarUrl: true, role: true } } } });
  const threads = new Map();
  for (const m of msgs) {
    const other = m.senderId === req.user.id ? m.receiver : m.sender;
    if (!threads.has(other.id)) threads.set(other.id, { user: other, last: m, unread: 0 });
    if (m.receiverId === req.user.id && !m.readAt) threads.get(other.id).unread++;
  }
  res.json([...threads.values()]);
}));

r.get('/messages/:userId', ah(async (req, res) => {
  const other = req.params.userId;
  const msgs = await prisma.message.findMany({ where: { OR: [{ senderId: req.user.id, receiverId: other }, { senderId: other, receiverId: req.user.id }] }, orderBy: { createdAt: 'asc' }, take: 200 });
  await prisma.message.updateMany({ where: { senderId: other, receiverId: req.user.id, readAt: null }, data: { readAt: new Date() } });
  res.json(msgs);
}));

const msgLimiter = rateLimit({ windowMs: 60 * 1000, limit: env.isTest ? 1000 : 30 });
r.post('/messages', msgLimiter, validate({ body: z.object({ to: z.string(), body: z.string().trim().min(1).max(2000) }) }), ah(async (req, res) => {
  const contacts = await allowedContacts(req.user);
  const to = contacts.find((c) => c.id === req.body.to);
  if (!to) throw forbidden('You cannot message this user');
  const receiver = await prisma.user.findUnique({ where: { id: to.id }, select: { gymId: true } });
  const gymId = req.user.gymId || receiver.gymId;
  if (!gymId) throw badRequest('No gym context for this conversation');
  const msg = await prisma.message.create({ data: { gymId, senderId: req.user.id, receiverId: to.id, body: req.body.body } });
  emitToUser(to.id, 'message', { ...msg, sender: { id: req.user.id, name: req.user.name, avatarUrl: req.user.avatarUrl } });
  // A lightweight in-app nudge, collapsed per sender (no email spam for chat).
  const recent = await prisma.notification.findFirst({ where: { userId: to.id, type: 'MESSAGE', readAt: null, title: `Message from ${req.user.name}` } });
  if (!recent) await notify(to.id, { type: 'MESSAGE', gymId, title: `Message from ${req.user.name}`, body: req.body.body.slice(0, 120), link: `/${{ MEMBER: 'member', TRAINER: 'trainer', GYM_ADMIN: 'admin', SUPER_ADMIN: 'super-admin' }[to.role]}/messages?with=${req.user.id}` });
  res.status(201).json(msg);
}));

// ───────── Uploads (Cloudinary) ─────────
const uploadLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: env.isTest ? 1000 : 60 });
r.post('/uploads', uploadLimiter, uploader.single('file'), ah(async (req, res) => {
  if (!req.file) throw badRequest('No file uploaded');
  const folder = { SUPER_ADMIN: 'platform', GYM_ADMIN: `gyms/${req.user.gymId}`, TRAINER: `gyms/${req.user.gymId}/trainers`, MEMBER: `gyms/${req.user.gymId}/members/${req.user.id}` }[req.user.role];
  res.status(201).json(await uploadToCloudinary(req.file, { folder, kind: req.query.kind }));
}));

// ───────── Support tickets ─────────
r.get('/tickets', ah(async (req, res) => {
  const where = req.user.role === 'SUPER_ADMIN' ? { scope: 'PLATFORM', ...(req.query.status ? { status: req.query.status } : {}) } : { createdById: req.user.id };
  res.json(await prisma.supportTicket.findMany({ where, orderBy: { updatedAt: 'desc' }, include: { createdBy: { select: { name: true, role: true, email: true } }, gym: { select: { name: true } }, replies: { orderBy: { createdAt: 'asc' }, include: { author: { select: { name: true, role: true } } } } } }));
}));
r.post('/tickets', validate({ body: z.object({ subject: z.string().min(3).max(150), description: z.string().min(5).max(4000), priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM') }) }), ah(async (req, res) => {
  // Gym admins raise tickets with FITCORE; members & trainers raise tickets with their gym.
  const scope = req.user.role === 'GYM_ADMIN' || !req.user.gymId ? 'PLATFORM' : 'GYM';
  const t = await prisma.supportTicket.create({ data: { ...req.body, scope, gymId: req.user.gymId, createdById: req.user.id } });
  const recipients = scope === 'PLATFORM'
    ? await prisma.user.findMany({ where: { role: 'SUPER_ADMIN' }, select: { id: true } })
    : await prisma.user.findMany({ where: { gymId: req.user.gymId, role: 'GYM_ADMIN' }, select: { id: true } });
  await notifyMany(recipients.map((u) => u.id), { type: 'TICKET', gymId: req.user.gymId, title: `New ${req.body.priority.toLowerCase()} priority ticket`, body: req.body.subject, link: scope === 'PLATFORM' ? '/super-admin/settings?tab=support' : '/admin/settings?tab=support' });
  res.status(201).json(t);
}));
r.post('/tickets/:id/reply', validate({ body: z.object({ body: z.string().min(1).max(4000), status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional() }) }), ah(async (req, res) => {
  const t = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
  const isOwner = t?.createdById === req.user.id;
  const isPlatformAgent = req.user.role === 'SUPER_ADMIN' && t?.scope === 'PLATFORM';
  if (!t || (!isOwner && !isPlatformAgent)) throw notFound('Ticket not found');
  await prisma.ticketReply.create({ data: { ticketId: t.id, authorId: req.user.id, body: req.body.body } });
  const updated = await prisma.supportTicket.update({ where: { id: t.id }, data: { status: req.body.status || (isOwner ? 'OPEN' : 'IN_PROGRESS'), ...(isPlatformAgent ? { assignedToId: req.user.id } : {}) } });
  if (isPlatformAgent) await notify(t.createdById, { type: 'TICKET', title: `Support replied: ${t.subject}`, body: req.body.body.slice(0, 140), link: '/admin/settings?tab=support' });
  res.json(updated);
}));

// ───────── AI assistant chat ─────────
const aiLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: env.isTest ? 1000 : 40, message: { error: { code: 'RATE_LIMITED', message: 'AI assistant limit reached, try again later' } } });
r.post('/ai/chat', aiLimiter, validate({ body: z.object({ messages: z.array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().min(1).max(4000) })).min(1).max(30) }) }), ah(async (req, res) => res.json(await chat(req.body.messages))));

// ───────── Calendar export (.ics) – works with Google Calendar "Add by URL / import" ─────────
const ics = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
r.get('/calendar.ics', ah(async (req, res) => {
  const events = [];
  const from = addDays(new Date(), -1); const to = addDays(new Date(), 60);
  if (req.user.role === 'MEMBER') {
    const m = await prisma.memberProfile.findUnique({ where: { userId: req.user.id } });
    const [bookings, sessions] = await Promise.all([
      prisma.classBooking.findMany({ where: { memberId: m.id, status: { in: ['CONFIRMED', 'PENDING'] }, schedule: { startsAt: { gte: from, lte: to } } }, include: { schedule: { include: { class: true } } } }),
      prisma.personalTrainingSession.findMany({ where: { memberId: m.id, status: 'ACCEPTED', startsAt: { gte: from, lte: to } } }),
    ]);
    bookings.forEach((b) => events.push({ id: b.id, title: b.schedule.class.name, start: b.schedule.startsAt, end: b.schedule.endsAt, location: b.schedule.class.location }));
    sessions.forEach((s) => events.push({ id: s.id, title: 'Personal training', start: s.startsAt, end: s.endsAt }));
  } else if (req.user.role === 'TRAINER') {
    const t = await prisma.trainerProfile.findUnique({ where: { userId: req.user.id } });
    const [classes, sessions] = await Promise.all([
      prisma.classSchedule.findMany({ where: { class: { trainerId: t.id }, status: 'SCHEDULED', startsAt: { gte: from, lte: to } }, include: { class: true } }),
      prisma.personalTrainingSession.findMany({ where: { trainerId: t.id, status: 'ACCEPTED', startsAt: { gte: from, lte: to } } }),
    ]);
    classes.forEach((c) => events.push({ id: c.id, title: `Teach: ${c.class.name}`, start: c.startsAt, end: c.endsAt, location: c.class.location }));
    sessions.forEach((s) => events.push({ id: s.id, title: 'PT session', start: s.startsAt, end: s.endsAt }));
  }
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FITCORE//EN', 'CALSCALE:GREGORIAN',
    ...events.flatMap((e) => ['BEGIN:VEVENT', `UID:${e.id}@fitcore`, `DTSTAMP:${ics(new Date())}`, `DTSTART:${ics(e.start)}`, `DTEND:${ics(e.end)}`, `SUMMARY:${e.title.replace(/[,;]/g, ' ')}`, ...(e.location ? [`LOCATION:${e.location.replace(/[,;]/g, ' ')}`] : []), 'END:VEVENT']),
    'END:VCALENDAR'].join('\r\n');
  res.header('Content-Type', 'text/calendar; charset=utf-8').attachment('fitcore.ics').send(body);
}));

r.get('/specializations', ah(async (_req, res) => res.json(await prisma.trainerSpecialization.findMany({ orderBy: { name: 'asc' } }))));

export default r;
