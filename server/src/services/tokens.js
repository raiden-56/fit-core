import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { prisma } from '../lib/prisma.js';

export const signAccessToken = (user) =>
  jwt.sign({ sub: user.id, role: user.role, gymId: user.gymId || null }, env.jwt.accessSecret, { expiresIn: env.jwt.accessTtl });

export const verifyAccessToken = (token) => jwt.verify(token, env.jwt.accessSecret);

const hash = (t) => crypto.createHash('sha256').update(t).digest('hex');

export async function issueRefreshToken(userId) {
  const token = crypto.randomBytes(48).toString('base64url');
  const expiresAt = new Date(Date.now() + env.jwt.refreshTtlDays * 864e5);
  await prisma.refreshToken.create({ data: { userId, tokenHash: hash(token), expiresAt } });
  return { token, expiresAt };
}

// Rotation: each refresh token can be used once. Re-use of a revoked token revokes the whole family,
// except within a short grace window so parallel refreshes (two tabs, a socket reconnect racing a page
// load) don't log the user out.
const REUSE_GRACE_MS = 30_000;
export async function rotateRefreshToken(token) {
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash: hash(token) } });
  if (!row) return null;
  if (row.revokedAt && Date.now() - row.revokedAt.getTime() < REUSE_GRACE_MS && row.expiresAt > new Date()) {
    const next = await issueRefreshToken(row.userId);
    return { userId: row.userId, ...next };
  }
  if (row.revokedAt) {
    await prisma.refreshToken.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date(), expiresAt: new Date() } });
    return null;
  }
  if (row.expiresAt < new Date()) return null;
  await prisma.refreshToken.update({ where: { id: row.id }, data: { revokedAt: new Date() } });
  const next = await issueRefreshToken(row.userId);
  return { userId: row.userId, ...next };
}

export async function revokeRefreshToken(token) {
  if (!token) return;
  await prisma.refreshToken.updateMany({ where: { tokenHash: hash(token), revokedAt: null }, data: { revokedAt: new Date(), expiresAt: new Date() } });
}

export const refreshCookieOptions = (expires) => ({
  httpOnly: true,
  secure: env.cookieSecure,
  sameSite: env.cookieSecure ? 'none' : 'lax',
  path: '/api/auth',
  expires,
});
