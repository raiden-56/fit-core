import { prisma } from '../lib/prisma.js';

export async function audit(req, action, { entity, entityId, meta, gymId } = {}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: req?.user?.id || null,
        gymId: gymId ?? req?.gymId ?? null,
        action, entity, entityId, meta,
        ip: req?.ip,
      },
    });
  } catch (e) {
    console.error('audit log failed', e.message);
  }
}
