import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ah, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { pagination, paged, addDays, startOfDay } from '../lib/utils.js';
import { integrations } from '../config/env.js';
import { paymentMode } from '../services/payments.js';

const r = Router();
const approvedGym = { status: 'APPROVED', deletedAt: null };

r.get('/meta', ah(async (_req, res) => {
  res.json({ integrations: { ...integrations, payments: paymentMode() } });
}));

r.get('/stats', ah(async (_req, res) => {
  const [gyms, trainers, members, classes] = await Promise.all([
    prisma.gym.count({ where: approvedGym }),
    prisma.trainerProfile.count({ where: { status: 'ACTIVE', gym: approvedGym } }),
    prisma.memberProfile.count({ where: { gym: approvedGym } }),
    prisma.class.count({ where: { isActive: true, deletedAt: null, gym: approvedGym } }),
  ]);
  res.json({ gyms, trainers, members, classes });
}));

r.get('/specializations', ah(async (_req, res) => {
  const list = await prisma.trainerSpecialization.findMany({ orderBy: { name: 'asc' }, include: { _count: { select: { trainers: true } } } });
  res.json(list);
}));

r.get('/plans', ah(async (_req, res) => {
  res.json(await prisma.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: { sortOrder: 'asc' } }));
}));

r.get('/content', ah(async (_req, res) => {
  const s = await prisma.platformSetting.findUnique({ where: { key: 'website' } });
  res.json(s?.value || {});
}));

r.get('/testimonials', ah(async (_req, res) => {
  const reviews = await prisma.review.findMany({ where: { rating: { gte: 4 }, comment: { not: null }, gym: approvedGym }, take: 9, orderBy: { createdAt: 'desc' }, include: { author: { select: { name: true, avatarUrl: true } }, gym: { select: { name: true } } } });
  res.json(reviews);
}));

r.get('/gyms', validate({ query: z.object({ q: z.string().optional(), city: z.string().optional(), category: z.string().optional(), page: z.string().optional(), pageSize: z.string().optional(), featured: z.string().optional() }) }), ah(async (req, res) => {
  const p = pagination(req.query, { defaultSize: 12 });
  const { q, city, category } = req.query;
  const where = {
    ...approvedGym,
    ...(q ? { OR: [{ name: { contains: q, mode: 'insensitive' } }, { city: { contains: q, mode: 'insensitive' } }, { description: { contains: q, mode: 'insensitive' } }] } : {}),
    ...(city ? { city: { equals: city, mode: 'insensitive' } } : {}),
    ...(category ? { categories: { has: category } } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.gym.findMany({
      where, skip: p.skip, take: p.take, orderBy: req.query.featured ? { rating: 'desc' } : { createdAt: 'desc' },
      select: { id: true, name: true, slug: true, tagline: true, logoUrl: true, coverUrl: true, city: true, address: true, rating: true, reviewCount: true, categories: true, facilities: true, openingTime: true, closingTime: true,
        _count: { select: { trainers: { where: { status: 'ACTIVE' } }, classes: { where: { isActive: true } } } },
        membershipPlans: { where: { isActive: true, deletedAt: null }, select: { price: true }, orderBy: { price: 'asc' }, take: 1 } },
    }),
    prisma.gym.count({ where }),
  ]);
  const cities = await prisma.gym.findMany({ where: approvedGym, distinct: ['city'], select: { city: true } });
  res.json({ ...paged(items, total, p), cities: cities.map((c) => c.city).filter(Boolean) });
}));

r.get('/gyms/:slug', ah(async (req, res) => {
  const gym = await prisma.gym.findFirst({
    where: { slug: req.params.slug, ...approvedGym },
    select: {
      id: true, name: true, slug: true, tagline: true, description: true, logoUrl: true, coverUrl: true, email: true, phone: true, address: true, city: true, state: true, pincode: true, latitude: true, longitude: true,
      openingTime: true, closingTime: true, facilities: true, photos: true, videos: true, socialLinks: true, categories: true, rating: true, reviewCount: true,
      branches: { where: { deletedAt: null }, select: { id: true, name: true, address: true, city: true, phone: true, isMain: true } },
      membershipPlans: { where: { isActive: true, deletedAt: null }, orderBy: { price: 'asc' } },
      trainers: { where: { status: 'ACTIVE', deletedAt: null }, select: { id: true, headline: true, experienceYears: true, rating: true, reviewCount: true, sessionFee: true, user: { select: { name: true, avatarUrl: true } }, specializations: { select: { name: true } } } },
      reviews: { where: { trainerId: null, classId: null }, take: 10, orderBy: { createdAt: 'desc' }, select: { id: true, rating: true, comment: true, createdAt: true, author: { select: { name: true, avatarUrl: true } } } },
    },
  });
  if (!gym) throw notFound('Gym not found');
  const upcoming = await prisma.classSchedule.findMany({
    where: { gymId: gym.id, status: 'SCHEDULED', startsAt: { gte: new Date(), lte: addDays(new Date(), 7) } },
    orderBy: { startsAt: 'asc' }, take: 12,
    include: { class: { select: { id: true, name: true, category: true, difficulty: true, coverUrl: true, durationMin: true, fee: true, trainer: { select: { user: { select: { name: true } } } } } } },
  });
  res.json({ ...gym, upcoming });
}));

const trainerSelect = {
  id: true, headline: true, bio: true, experienceYears: true, certifications: true, languages: true, sessionFee: true, rating: true, reviewCount: true, socialLinks: true,
  user: { select: { name: true, avatarUrl: true } },
  gym: { select: { id: true, name: true, slug: true, city: true } },
  branch: { select: { name: true } },
  specializations: { select: { id: true, name: true, slug: true } },
  availability: { select: { dayOfWeek: true, startTime: true, endTime: true } },
};

r.get('/trainers', validate({ query: z.object({ q: z.string().optional(), category: z.string().optional(), minExp: z.coerce.number().optional(), maxPrice: z.coerce.number().optional(), minRating: z.coerce.number().optional(), day: z.coerce.number().min(0).max(6).optional(), gymId: z.string().optional(), sort: z.enum(['rating', 'experience', 'price']).optional(), page: z.string().optional(), pageSize: z.string().optional() }) }), ah(async (req, res) => {
  const p = pagination(req.query, { defaultSize: 12 });
  const { q, category, minExp, maxPrice, minRating, day, gymId, sort } = req.query;
  const where = {
    status: 'ACTIVE', deletedAt: null, gym: approvedGym,
    ...(gymId ? { gymId } : {}),
    ...(q ? { OR: [{ user: { name: { contains: q, mode: 'insensitive' } } }, { headline: { contains: q, mode: 'insensitive' } }] } : {}),
    ...(category ? { specializations: { some: { slug: category } } } : {}),
    ...(minExp ? { experienceYears: { gte: minExp } } : {}),
    ...(maxPrice ? { sessionFee: { lte: maxPrice * 100 } } : {}),
    ...(minRating ? { rating: { gte: minRating } } : {}),
    ...(day !== undefined ? { availability: { some: { dayOfWeek: day } } } : {}),
  };
  const orderBy = sort === 'experience' ? { experienceYears: 'desc' } : sort === 'price' ? { sessionFee: 'asc' } : { rating: 'desc' };
  const [items, total] = await Promise.all([prisma.trainerProfile.findMany({ where, skip: p.skip, take: p.take, orderBy, select: trainerSelect }), prisma.trainerProfile.count({ where })]);
  res.json(paged(items, total, p));
}));

r.get('/trainers/:id', ah(async (req, res) => {
  const t = await prisma.trainerProfile.findFirst({
    where: { id: req.params.id, status: 'ACTIVE', deletedAt: null, gym: approvedGym },
    select: {
      ...trainerSelect,
      reviews: { take: 20, orderBy: { createdAt: 'desc' }, select: { id: true, rating: true, comment: true, createdAt: true, author: { select: { name: true, avatarUrl: true } } } },
      classes: { where: { isActive: true, deletedAt: null }, select: { id: true, name: true, category: true, startTime: true, endTime: true, difficulty: true, coverUrl: true, recurrence: true, daysOfWeek: true } },
      _count: { select: { members: true, ptSessions: { where: { status: 'COMPLETED' } } } },
    },
  });
  if (!t) throw notFound('Trainer not found');
  res.json(t);
}));

r.get('/classes', validate({ query: z.object({ category: z.string().optional(), gymId: z.string().optional(), date: z.string().optional(), q: z.string().optional(), page: z.string().optional(), pageSize: z.string().optional() }) }), ah(async (req, res) => {
  const p = pagination(req.query, { defaultSize: 24 });
  const from = req.query.date ? startOfDay(new Date(req.query.date)) : new Date();
  const to = req.query.date ? addDays(from, 1) : addDays(from, 14);
  const where = {
    status: 'SCHEDULED', startsAt: { gte: from, lt: to }, gym: approvedGym,
    ...(req.query.gymId ? { gymId: req.query.gymId } : {}),
    class: { isActive: true, deletedAt: null, ...(req.query.category ? { category: { equals: req.query.category, mode: 'insensitive' } } : {}), ...(req.query.q ? { name: { contains: req.query.q, mode: 'insensitive' } } : {}) },
  };
  const [items, total] = await Promise.all([
    prisma.classSchedule.findMany({
      where, skip: p.skip, take: p.take, orderBy: { startsAt: 'asc' },
      include: { class: { select: { id: true, name: true, category: true, description: true, difficulty: true, coverUrl: true, durationMin: true, fee: true, location: true, rating: true, equipment: true, trainer: { select: { id: true, user: { select: { name: true, avatarUrl: true } } } } } }, gym: { select: { name: true, slug: true, city: true } } },
    }),
    prisma.classSchedule.count({ where }),
  ]);
  const categories = await prisma.class.findMany({ where: { isActive: true, deletedAt: null, gym: approvedGym }, distinct: ['category'], select: { category: true } });
  res.json({ ...paged(items, total, p), categories: categories.map((c) => c.category) });
}));

r.post('/newsletter', validate({ body: z.object({ email: z.string().trim().toLowerCase().email() }) }), ah(async (req, res) => {
  await prisma.newsletterSubscriber.upsert({ where: { email: req.body.email }, update: {}, create: { email: req.body.email } });
  res.json({ ok: true });
}));

r.post('/contact', validate({ body: z.object({ name: z.string().trim().min(2).max(80), email: z.string().email(), subject: z.string().max(120).optional(), message: z.string().trim().min(10).max(2000) }) }), ah(async (req, res) => {
  await prisma.contactMessage.create({ data: req.body });
  res.status(201).json({ ok: true });
}));

export default r;
