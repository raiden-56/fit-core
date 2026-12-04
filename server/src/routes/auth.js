import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma } from '../lib/prisma.js';
import { ah, badRequest, conflict, unauthorized, notFound, forbidden } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { signAccessToken, issueRefreshToken, rotateRefreshToken, revokeRefreshToken, refreshCookieOptions } from '../services/tokens.js';
import { publicUser } from '../lib/utils.js';
import { sendEmail } from '../services/channels.js';
import { notify } from '../services/notify.js';
import { audit } from '../services/audit.js';
import { env, integrations } from '../config/env.js';

const r = Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: env.isTest ? 1000 : 30, standardHeaders: true, legacyHeaders: false, message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts, try again in a few minutes' } } });

const password = z.string().min(8, 'Password must be at least 8 characters').max(100).regex(/[A-Za-z]/, 'Include a letter').regex(/\d/, 'Include a number');

export async function loadMe(userId) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      gym: { select: { id: true, name: true, slug: true, logoUrl: true, status: true } },
      ownedGyms: { where: { deletedAt: null }, select: { id: true, name: true, slug: true, status: true } },
      trainerProfile: { select: { id: true, status: true, gymId: true } },
      memberProfile: { select: { id: true, gymId: true, qrCode: true, points: true, currentStreak: true } },
    },
  });
  return publicUser(user);
}

async function startSession(res, user) {
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  const { token, expiresAt } = await issueRefreshToken(user.id);
  res.cookie('fc_refresh', token, refreshCookieOptions(expiresAt));
  return { accessToken: signAccessToken(user), user: await loadMe(user.id) };
}

r.post('/register', authLimiter, validate({
  body: z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().email(),
    phone: z.string().trim().min(8).max(15).optional(),
    password,
    accountType: z.enum(['MEMBER', 'GYM_OWNER']),
    gymSlug: z.string().optional(),
  }),
}), ah(async (req, res) => {
  const { name, email, phone, password: pw, accountType, gymSlug } = req.body;
  if (await prisma.user.findUnique({ where: { email } })) throw conflict('An account with this email already exists');
  const passwordHash = await bcrypt.hash(pw, 12);
  let user;
  if (accountType === 'MEMBER') {
    if (!gymSlug) throw badRequest('Choose the gym you want to join');
    const gym = await prisma.gym.findFirst({ where: { slug: gymSlug, status: 'APPROVED', deletedAt: null } });
    if (!gym) throw notFound('Gym not found or not accepting members');
    user = await prisma.user.create({ data: { name, email, phone, passwordHash, role: 'MEMBER', gymId: gym.id, memberProfile: { create: { gymId: gym.id } } } });
    const admins = await prisma.user.findMany({ where: { gymId: gym.id, role: 'GYM_ADMIN' }, select: { id: true } });
    for (const a of admins) await notify(a.id, { type: 'NEW_MEMBER', gymId: gym.id, title: 'New member registered', body: `${name} just joined ${gym.name}.`, link: '/admin/members' });
    await notify(user.id, { type: 'WELCOME', gymId: gym.id, title: `Welcome to ${gym.name}! 💪`, body: 'Pick a membership plan to activate your account and start booking classes.', link: '/member/membership', channels: ['EMAIL', 'WHATSAPP'], template: 'WELCOME_MEMBER', vars: { name, gym: gym.name } });
  } else {
    user = await prisma.user.create({ data: { name, email, phone, passwordHash, role: 'GYM_ADMIN' } });
    await notify(user.id, { type: 'WELCOME', title: 'Welcome to FITCORE', body: 'Create your gym profile and submit it for verification to get started.', link: '/admin/onboarding', channels: ['EMAIL'] });
  }
  await audit({ user, ip: req.ip }, 'user.register', { entity: 'User', entityId: user.id, gymId: user.gymId });
  res.status(201).json(await startSession(res, user));
}));

r.post('/login', authLimiter, validate({ body: z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) }) }), ah(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { email: req.body.email } });
  const ok = user && !user.deletedAt && (await bcrypt.compare(req.body.password, user.passwordHash));
  if (!ok) throw unauthorized('Invalid email or password');
  if (user.status === 'BLOCKED') throw forbidden('Your account has been blocked. Contact support.');
  if (user.status === 'PENDING') throw forbidden('Please accept your invitation first');
  await audit({ user, ip: req.ip }, 'user.login', { entity: 'User', entityId: user.id, gymId: user.gymId });
  res.json(await startSession(res, user));
}));

r.post('/refresh', ah(async (req, res) => {
  const token = req.cookies?.fc_refresh;
  if (!token) throw unauthorized('No session');
  const rotated = await rotateRefreshToken(token);
  if (!rotated) { res.clearCookie('fc_refresh', refreshCookieOptions()); throw unauthorized('Session expired'); }
  const user = await prisma.user.findUnique({ where: { id: rotated.userId } });
  if (!user || user.deletedAt || user.status === 'BLOCKED') throw unauthorized('Session expired');
  res.cookie('fc_refresh', rotated.token, refreshCookieOptions(rotated.expiresAt));
  res.json({ accessToken: signAccessToken(user), user: await loadMe(user.id) });
}));

r.post('/logout', ah(async (req, res) => {
  await revokeRefreshToken(req.cookies?.fc_refresh);
  res.clearCookie('fc_refresh', refreshCookieOptions());
  res.json({ ok: true });
}));

r.get('/me', authenticate, ah(async (req, res) => res.json({ user: await loadMe(req.user.id) })));

r.patch('/profile', authenticate, validate({ body: z.object({ name: z.string().trim().min(2).max(80).optional(), phone: z.string().trim().max(15).optional(), avatarUrl: z.string().url().or(z.literal('')).optional() }) }), ah(async (req, res) => {
  await prisma.user.update({ where: { id: req.user.id }, data: req.body });
  res.json({ user: await loadMe(req.user.id) });
}));

r.post('/change-password', authenticate, validate({ body: z.object({ currentPassword: z.string(), newPassword: password }) }), ah(async (req, res) => {
  if (!(await bcrypt.compare(req.body.currentPassword, req.user.passwordHash))) throw badRequest('Current password is incorrect');
  await prisma.user.update({ where: { id: req.user.id }, data: { passwordHash: await bcrypt.hash(req.body.newPassword, 12) } });
  await prisma.refreshToken.updateMany({ where: { userId: req.user.id, revokedAt: null }, data: { revokedAt: new Date(), expiresAt: new Date() } });
  await audit(req, 'user.change_password', { entity: 'User', entityId: req.user.id });
  res.json({ ok: true });
}));

r.post('/forgot-password', authLimiter, validate({ body: z.object({ email: z.string().trim().toLowerCase().email() }) }), ah(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { email: req.body.email } });
  let devResetUrl;
  if (user && !user.deletedAt) {
    const token = crypto.randomBytes(32).toString('hex');
    await prisma.user.update({ where: { id: user.id }, data: { resetToken: token, resetTokenExp: new Date(Date.now() + 60 * 60 * 1000) } });
    const url = `${env.clientUrls[0]}/reset-password?token=${token}`;
    await sendEmail({ to: user.email, subject: 'Reset your FITCORE password', text: `Hi ${user.name},\n\nUse this link to reset your password (valid for 1 hour):\n${url}\n\nIf you didn't request this, ignore this email.` });
    // Only in local development without SMTP: surface the link so the flow can be tested.
    if (!env.isProd && !integrations.email) devResetUrl = url;
  }
  res.json({ ok: true, message: 'If that email is registered, a reset link has been sent.', devResetUrl });
}));

r.post('/reset-password', authLimiter, validate({ body: z.object({ token: z.string().min(10), password }) }), ah(async (req, res) => {
  const user = await prisma.user.findFirst({ where: { resetToken: req.body.token, resetTokenExp: { gt: new Date() } } });
  if (!user) throw badRequest('This reset link is invalid or has expired');
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(req.body.password, 12), resetToken: null, resetTokenExp: null } });
  await prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date(), expiresAt: new Date() } });
  res.json({ ok: true });
}));

// Trainer invitations
r.get('/invite/:token', ah(async (req, res) => {
  const tp = await prisma.trainerProfile.findUnique({ where: { inviteToken: req.params.token }, include: { user: { select: { name: true, email: true } }, gym: { select: { name: true, logoUrl: true } } } });
  if (!tp || tp.status !== 'INVITED') throw notFound('Invitation not found or already used');
  res.json({ name: tp.user.name, email: tp.user.email, gym: tp.gym });
}));

r.post('/accept-invite', authLimiter, validate({ body: z.object({ token: z.string(), password, name: z.string().trim().min(2).optional(), phone: z.string().optional() }) }), ah(async (req, res) => {
  const tp = await prisma.trainerProfile.findUnique({ where: { inviteToken: req.body.token }, include: { user: true } });
  if (!tp || tp.status !== 'INVITED') throw notFound('Invitation not found or already used');
  const user = await prisma.user.update({
    where: { id: tp.userId },
    data: { passwordHash: await bcrypt.hash(req.body.password, 12), status: 'ACTIVE', name: req.body.name || tp.user.name, phone: req.body.phone || tp.user.phone, trainerProfile: { update: { status: 'PENDING_APPROVAL', inviteToken: null } } },
  });
  const admins = await prisma.user.findMany({ where: { gymId: tp.gymId, role: 'GYM_ADMIN' }, select: { id: true } });
  for (const a of admins) await notify(a.id, { type: 'TRAINER_ONBOARDED', gymId: tp.gymId, title: 'Trainer accepted invitation', body: `${user.name} completed sign-up. Review their profile and approve them.`, link: '/admin/trainers' });
  res.json(await startSession(res, user));
}));

export default r;
