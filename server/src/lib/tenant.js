import { prisma } from './prisma.js';
import { notFound } from './errors.js';

/**
 * Load a row by id ONLY if it belongs to the caller's gym. Returns 404 (not 403) for other
 * tenants' rows so the existence of foreign records is never leaked.
 */
export async function findOwned(model, id, gymId, args = {}) {
  const row = await prisma[model].findFirst({ ...args, where: { ...(args.where || {}), id, gymId } });
  if (!row) throw notFound(`${model} not found`);
  return row;
}
