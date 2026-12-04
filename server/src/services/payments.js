import crypto from 'node:crypto';
import Razorpay from 'razorpay';
import { prisma } from '../lib/prisma.js';
import { env, integrations } from '../config/env.js';
import { badRequest, notFound, HttpError } from '../lib/errors.js';
import { addDays } from '../lib/utils.js';
import { notify } from './notify.js';
import { emitToGym, emitToPlatform } from '../lib/socket.js';

let rzp = null;
export const razorpay = () => {
  if (!integrations.razorpay) return null;
  if (!rzp) rzp = new Razorpay({ key_id: env.razorpay.keyId, key_secret: env.razorpay.keySecret });
  return rzp;
};

/** Payment mode: real Razorpay (test or live keys) or a clearly labelled local demo checkout. */
export const paymentMode = () => (integrations.razorpay ? 'razorpay' : env.isProd ? 'disabled' : 'demo');

/**
 * Create a Payment row + Razorpay order. Returns what the client needs to open checkout.
 * kind SAAS and MEMBERSHIP are separate ledgers; callers must pass the right one.
 */
export async function createCheckout({ kind, purpose, gymId, user, amount, description, links = {}, meta }) {
  if (amount <= 0) throw badRequest('Amount must be greater than zero');
  const mode = paymentMode();
  if (mode === 'disabled') throw new HttpError(503, 'Online payments are not configured', 'PAYMENTS_DISABLED');
  const payment = await prisma.payment.create({
    data: { kind, purpose, gymId, userId: user.id, amount, description, provider: mode === 'demo' ? 'DEMO' : 'RAZORPAY', isDemo: mode === 'demo', meta, ...links },
  });
  let orderId;
  if (mode === 'razorpay') {
    const order = await razorpay().orders.create({ amount, currency: 'INR', receipt: payment.id, notes: { paymentId: payment.id, kind, purpose, gymId } });
    orderId = order.id;
  } else {
    orderId = `demo_order_${payment.id}`;
  }
  await prisma.payment.update({ where: { id: payment.id }, data: { razorpayOrderId: orderId } });
  return {
    mode,
    paymentId: payment.id,
    orderId,
    amount,
    currency: 'INR',
    keyId: mode === 'razorpay' ? env.razorpay.keyId : null,
    description,
    prefill: { name: user.name, email: user.email, contact: user.phone || '' },
  };
}

export function verifyCheckoutSignature({ orderId, paymentId, signature }) {
  const expected = crypto.createHmac('sha256', env.razorpay.keySecret).update(`${orderId}|${paymentId}`).digest('hex');
  return safeEqual(expected, signature);
}

export function verifyWebhookSignature(rawBody, signature) {
  if (!env.razorpay.webhookSecret || !signature) return false;
  const expected = crypto.createHmac('sha256', env.razorpay.webhookSecret).update(rawBody).digest('hex');
  return safeEqual(expected, signature);
}

function safeEqual(a, b) {
  const ab = Buffer.from(String(a)); const bb = Buffer.from(String(b || ''));
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

async function nextInvoiceNumber(tx, kind, gymId) {
  const ym = new Date().toISOString().slice(0, 7).replace('-', '');
  if (kind === 'SAAS') {
    const n = await tx.invoice.count({ where: { kind: 'SAAS' } });
    return `FC-SAAS-${ym}-${String(n + 1).padStart(5, '0')}`;
  }
  const gym = await tx.gym.findUnique({ where: { id: gymId }, select: { slug: true } });
  const prefix = gym.slug.replace(/-/g, '').slice(0, 6).toUpperCase();
  const n = await tx.invoice.count({ where: { gymId, kind: 'MEMBERSHIP' } });
  return `${prefix}-${ym}-${String(n + 1).padStart(5, '0')}`;
}

/**
 * Idempotently mark a payment as PAID and apply its side-effects in one DB transaction.
 * Safe to call from both the client verify endpoint and the webhook – only the first call wins.
 */
export async function fulfillPayment(paymentId, { razorpayPaymentId, method } = {}) {
  const result = await prisma.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({
      where: { id: paymentId, status: { in: ['CREATED', 'FAILED'] } },
      data: { status: 'PAID', paidAt: new Date(), razorpayPaymentId: razorpayPaymentId || undefined, method: method || undefined, failureReason: null },
    });
    const payment = await tx.payment.findUnique({ where: { id: paymentId }, include: { user: true, gym: true } });
    if (!payment) throw notFound('Payment not found');
    if (claimed.count === 0) return { payment, already: true };

    const items = [];
    if (payment.purpose === 'SAAS_SUBSCRIPTION') {
      const { planId, billingCycle } = payment.meta || {};
      const plan = await tx.subscriptionPlan.findUnique({ where: { id: planId } });
      if (!plan) throw badRequest('Plan missing on payment');
      const days = billingCycle === 'YEARLY' ? 365 : 30;
      const current = await tx.gymSubscription.findFirst({ where: { gymId: payment.gymId, status: { in: ['ACTIVE', 'TRIALING'] }, endDate: { gte: new Date() } }, orderBy: { endDate: 'desc' } });
      let sub;
      if (current && current.planId === plan.id && current.status === 'ACTIVE') {
        sub = await tx.gymSubscription.update({ where: { id: current.id }, data: { endDate: addDays(current.endDate, days), billingCycle } });
      } else {
        if (current) await tx.gymSubscription.update({ where: { id: current.id }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
        sub = await tx.gymSubscription.create({ data: { gymId: payment.gymId, planId: plan.id, billingCycle, status: 'ACTIVE', startDate: new Date(), endDate: addDays(new Date(), days) } });
      }
      await tx.payment.update({ where: { id: payment.id }, data: { gymSubscriptionId: sub.id } });
      items.push({ description: `FITCORE ${plan.name} plan (${billingCycle.toLowerCase()})`, amount: payment.amount });
    }

    if (payment.purpose === 'MEMBERSHIP' && payment.memberSubscriptionId) {
      const ms = await tx.memberSubscription.findUnique({ where: { id: payment.memberSubscriptionId }, include: { plan: true } });
      // Upgrade: end the old plan now and start the new one immediately (credit was applied at checkout).
      // Renewal: extend from the end of the member's current active membership at this gym.
      let start = new Date();
      if (payment.meta?.upgradeFrom) {
        await tx.memberSubscription.updateMany({ where: { id: payment.meta.upgradeFrom, memberId: ms.memberId, status: { in: ['ACTIVE', 'FROZEN'] } }, data: { status: 'CANCELLED', cancelledAt: new Date(), endDate: new Date() } });
      } else {
        const active = await tx.memberSubscription.findFirst({
          where: { memberId: ms.memberId, gymId: ms.gymId, status: 'ACTIVE', endDate: { gte: new Date() }, id: { not: ms.id } },
          orderBy: { endDate: 'desc' },
        });
        if (active) start = active.endDate;
      }
      await tx.memberSubscription.update({ where: { id: ms.id }, data: { status: 'ACTIVE', startDate: start, endDate: addDays(start, ms.plan.durationDays) } });
      if (ms.couponId) await tx.coupon.update({ where: { id: ms.couponId }, data: { usedCount: { increment: 1 } } });
      items.push({ description: `${ms.plan.name} membership (${ms.plan.durationDays} days)`, amount: payment.amount });
    }

    if (payment.purpose === 'CLASS_BOOKING' && payment.bookingId) {
      const b = await tx.classBooking.update({ where: { id: payment.bookingId }, data: { status: 'CONFIRMED' }, include: { schedule: { include: { class: true } } } });
      items.push({ description: `Class: ${b.schedule.class.name} (${b.schedule.startsAt.toISOString().slice(0, 16).replace('T', ' ')})`, amount: payment.amount });
    }

    if (payment.purpose === 'PERSONAL_TRAINING' && payment.ptSessionId) {
      const s = await tx.personalTrainingSession.update({ where: { id: payment.ptSessionId }, data: { isPaid: true } });
      items.push({ description: `Personal training session (${s.startsAt.toISOString().slice(0, 10)})`, amount: payment.amount });
    }

    // Prices are GST-inclusive (18%).
    const subtotal = Math.round(payment.amount / 1.18);
    const number = await nextInvoiceNumber(tx, payment.kind, payment.gymId);
    const billTo = payment.kind === 'SAAS'
      ? { name: payment.gym.name, email: payment.user.email, address: payment.gym.address, gst: payment.gym.gstNumber }
      : { name: payment.user.name, email: payment.user.email, phone: payment.user.phone };
    await tx.invoice.create({ data: { number, kind: payment.kind, paymentId: payment.id, gymId: payment.gymId, billTo, items, subtotal, tax: payment.amount - subtotal, total: payment.amount } });
    return { payment, already: false };
  });

  if (!result.already) {
    const p = result.payment;
    await notify(p.userId, {
      type: 'PAYMENT', gymId: p.gymId, title: 'Payment successful',
      body: `We received ₹${(p.amount / 100).toLocaleString('en-IN')} for ${p.description || 'your purchase'}.${p.isDemo ? ' (demo payment – no money moved)' : ''}`,
      link: p.kind === 'SAAS' ? '/admin/settings?tab=billing' : '/member/payments', channels: ['EMAIL'],
    });
    if (p.kind === 'SAAS') emitToPlatform('payment', { id: p.id }); else emitToGym(p.gymId, 'payment', { id: p.id });
  }
  return result;
}

export async function failPayment(paymentId, reason) {
  const p = await prisma.payment.findUnique({ where: { id: paymentId } });
  if (!p || p.status !== 'CREATED') return p;
  const updated = await prisma.payment.update({ where: { id: paymentId }, data: { status: 'FAILED', failureReason: reason?.slice(0, 300) } });
  await notify(p.userId, { type: 'PAYMENT_FAILED', gymId: p.gymId, title: 'Payment failed', body: `Your payment for ${p.description || 'your purchase'} did not go through. ${reason || ''}`.trim(), link: p.kind === 'SAAS' ? '/admin/settings?tab=billing' : '/member/payments', channels: ['EMAIL'] });
  return updated;
}

/** Refund (full or partial). Uses Razorpay when the payment went through it. */
export async function refundPayment(paymentId, { amount, reason }) {
  const p = await prisma.payment.findUnique({ where: { id: paymentId }, include: { refunds: true } });
  if (!p) throw notFound('Payment not found');
  if (!['PAID', 'PARTIALLY_REFUNDED'].includes(p.status)) throw badRequest('Only paid payments can be refunded');
  const refunded = p.refunds.filter((r) => r.status !== 'FAILED').reduce((s, r) => s + r.amount, 0);
  const amt = amount ?? p.amount - refunded;
  if (amt <= 0 || amt + refunded > p.amount) throw badRequest('Refund amount exceeds the refundable balance');

  let razorpayRefundId = null; let status = 'PROCESSED';
  if (p.provider === 'RAZORPAY' && p.razorpayPaymentId) {
    const r = await razorpay().payments.refund(p.razorpayPaymentId, { amount: amt, notes: { reason: reason || '' } });
    razorpayRefundId = r.id; status = r.status === 'processed' ? 'PROCESSED' : 'PENDING';
  }
  return prisma.$transaction(async (tx) => {
    const refund = await tx.refund.create({ data: { paymentId, amount: amt, reason, status, razorpayRefundId, processedAt: status === 'PROCESSED' ? new Date() : null } });
    await tx.payment.update({ where: { id: paymentId }, data: { status: amt + refunded >= p.amount ? 'REFUNDED' : 'PARTIALLY_REFUNDED' } });
    return refund;
  });
}
