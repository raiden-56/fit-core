import { Prisma } from '@prisma/client';
import { HttpError } from '../lib/errors.js';
import { env } from '../config/env.js';

export function notFoundHandler(req, res) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.originalUrl} not found` } });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') return res.status(409).json({ error: { code: 'DUPLICATE', message: `A record with this ${(err.meta?.target || []).join(', ') || 'value'} already exists` } });
    if (err.code === 'P2025') return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Record not found' } });
  }
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Payload too large' } });
  if (err?.name === 'MulterError') return res.status(400).json({ error: { code: 'UPLOAD_ERROR', message: err.message } });
  if (!env.isTest) console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL', message: env.isProd ? 'Something went wrong' : err.message } });
}
