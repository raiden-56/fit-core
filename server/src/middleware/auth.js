import { prisma } from '../lib/prisma.js';
import { verifyAccessToken } from '../services/tokens.js';
import { forbidden, unauthorized, paymentRequired, HttpError } from '../lib/errors.js';

// Verifies the JWT and loads the user + role-specific profile. Sets:
//   req.user, req.gymId (tenant), req.trainer, req.member
export async function authenticate(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw unauthorized();
    let payload;
    try { payload = verifyAccessToken(token); } catch { throw new HttpError(401, 'Session expired', 'TOKEN_EXPIRED'); }
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { trainerProfile: true, memberProfile: true },
    });
    if (!user || user.deletedAt) throw unauthorized('Account not found');
    if (user.status === 'BLOCKED') throw forbidden('Your account has been blocked. Contact support.');
    req.user = user;
    req.gymId = user.gymId;
    req.trainer = user.trainerProfile;
    req.member = user.memberProfile;
    next();
  } catch (e) { next(e); }
}

export const authorize = (...roles) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (!roles.includes(req.user.role)) return next(forbidden());
  next();
};

// Fine-grained permission check backed by Role → Permission tables (cached in memory).
let permCache = null; let permCacheAt = 0;
async function loadPermissions() {
  if (permCache && Date.now() - permCacheAt < 60_000) return permCache;
  const roles = await prisma.role.findMany({ include: { permissions: { include: { permission: true } } } });
  permCache = Object.fromEntries(roles.map((r) => [r.name, new Set(r.permissions.map((p) => p.permission.key))]));
  permCacheAt = Date.now();
  return permCache;
}
export const clearPermissionCache = () => { permCache = null; };

export const requirePermission = (key) => async (req, _res, next) => {
  try {
    const perms = await loadPermissions();
    const set = perms[req.user.role];
    if (!set || (!set.has(key) && !set.has('*'))) throw forbidden(`Missing permission: ${key}`);
    next();
  } catch (e) { next(e); }
};

// Every gym-scoped request must have a tenant. Gym staff can never pick a different gymId.
export const requireGym = (req, _res, next) => {
  if (!req.gymId) return next(new HttpError(403, 'No gym is linked to this account yet', 'NO_GYM'));
  next();
};

export const requireTrainerProfile = (req, _res, next) => {
  if (!req.trainer) return next(forbidden('Trainer profile not found'));
  if (req.trainer.status !== 'ACTIVE') return next(new HttpError(403, 'Your trainer profile is awaiting approval', 'TRAINER_NOT_ACTIVE'));
  next();
};

export const requireMemberProfile = (req, _res, next) => {
  if (!req.member) return next(forbidden('Member profile not found'));
  next();
};

// Gate gym features on an approved gym with an active SaaS subscription; optionally a plan feature flag.
export const requireActiveGym = (feature) => async (req, _res, next) => {
  try {
    const gym = await prisma.gym.findUnique({
      where: { id: req.gymId },
      include: { subscriptions: { where: { status: { in: ['TRIALING', 'ACTIVE'] }, endDate: { gte: new Date() } }, include: { plan: true }, orderBy: { endDate: 'desc' }, take: 1 } },
    });
    if (!gym) throw forbidden('Gym not found');
    if (gym.status === 'SUSPENDED') throw new HttpError(403, 'This gym is suspended. Contact FITCORE support.', 'GYM_SUSPENDED');
    if (gym.status !== 'APPROVED') throw new HttpError(403, 'Gym is awaiting approval', 'GYM_NOT_APPROVED');
    const sub = gym.subscriptions[0];
    if (!sub) throw paymentRequired('Your FITCORE subscription is inactive. Choose a plan to continue.');
    if (feature && !sub.plan.features.includes(feature)) {
      throw new HttpError(402, `Your ${sub.plan.name} plan does not include this feature. Upgrade to unlock it.`, 'FEATURE_LOCKED', { feature });
    }
    req.gym = gym;
    req.gymPlan = sub.plan;
    next();
  } catch (e) { next(e); }
};
