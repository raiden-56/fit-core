import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { ah, badRequest, forbidden, notFound } from '../lib/errors.js';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { fulfillPayment, failPayment, paymentMode, verifyCheckoutSignature, verifyWebhookSignature } from '../services/payments.js';
import { renderInvoicePdf } from '../services/invoicePdf.js';
import { env } from '../config/env.js';

const r = Router();

/**
 * Razorpay webhook. Mounted with express.raw() so the HMAC is computed over the exact bytes.
 * Configure in Razorpay dashboard → Webhooks → URL: <API>/api/payments/webhook,
 * events: payment.captured, payment.failed, refund.processed. Secret = RAZORPAY_WEBHOOK_SECRET.
 */
export async function webhookHandler(req, res) {
  const signature = req.headers['x-razorpay-signature'];
  if (!verifyWebhookSignature(req.body, signature)) return res.status(400).json({ error: { code: 'BAD_SIGNATURE', message: 'Invalid webhook signature' } });
  let event;
  try { event = JSON.parse(req.body.toString('utf8')); } catch { return res.status(400).json({ error: { code: 'BAD_JSON' } }); }
  try {
    const entity = event.payload?.payment?.entity;
    if (event.event === 'payment.captured' || event.event === 'order.paid') {
      const p = await prisma.payment.findUnique({ where: { razorpayOrderId: entity?.order_id } });
      if (p) await fulfillPayment(p.id, { razorpayPaymentId: entity.id, method: entity.method });
    } else if (event.event === 'payment.failed') {
      const p = await prisma.payment.findUnique({ where: { razorpayOrderId: entity?.order_id } });
      if (p) await failPayment(p.id, entity.error_description);
    } else if (event.event === 'refund.processed') {
      const refund = event.payload?.refund?.entity;
      if (refund) await prisma.refund.updateMany({ where: { razorpayRefundId: refund.id }, data: { status: 'PROCESSED', processedAt: new Date() } });
    }
    res.json({ ok: true });
  } catch (e) {
    console.error('[webhook]', e);
    res.status(500).json({ error: { code: 'WEBHOOK_ERROR' } }); // Razorpay retries on non-2xx
  }
}

r.use(authenticate);

async function ownPayment(req, id) {
  const p = await prisma.payment.findUnique({ where: { id } });
  if (!p || p.userId !== req.user.id) throw notFound('Payment not found');
  return p;
}

// Client-side confirmation after Razorpay Checkout succeeds. The webhook is the source of truth;
// this just makes the UI instant. Both paths are idempotent.
r.post('/verify', validate({ body: z.object({ paymentId: z.string(), razorpay_order_id: z.string(), razorpay_payment_id: z.string(), razorpay_signature: z.string() }) }), ah(async (req, res) => {
  const p = await ownPayment(req, req.body.paymentId);
  if (p.razorpayOrderId !== req.body.razorpay_order_id) throw badRequest('Order mismatch');
  if (!verifyCheckoutSignature({ orderId: req.body.razorpay_order_id, paymentId: req.body.razorpay_payment_id, signature: req.body.razorpay_signature })) throw badRequest('Payment signature verification failed');
  const { payment } = await fulfillPayment(p.id, { razorpayPaymentId: req.body.razorpay_payment_id });
  res.json({ ok: true, status: 'PAID', paymentId: payment.id });
}));

r.post('/failed', validate({ body: z.object({ paymentId: z.string(), reason: z.string().max(300).optional() }) }), ah(async (req, res) => {
  const p = await ownPayment(req, req.body.paymentId);
  await failPayment(p.id, req.body.reason || 'Payment was cancelled or failed');
  res.json({ ok: true });
}));

// Development-only sandbox: completes a DEMO payment without a gateway. Disabled in production
// and whenever real Razorpay keys are configured.
r.post('/demo-complete', validate({ body: z.object({ paymentId: z.string(), method: z.enum(['upi', 'card', 'netbanking', 'wallet']).default('upi'), outcome: z.enum(['success', 'failure']).default('success') }) }), ah(async (req, res) => {
  if (env.isProd || paymentMode() !== 'demo') throw forbidden('Demo payments are disabled');
  const p = await ownPayment(req, req.body.paymentId);
  if (!p.isDemo) throw badRequest('Not a demo payment');
  if (req.body.outcome === 'failure') { await failPayment(p.id, 'Simulated failure (demo)'); return res.json({ ok: false, status: 'FAILED' }); }
  await fulfillPayment(p.id, { razorpayPaymentId: `demo_pay_${p.id}`, method: req.body.method });
  res.json({ ok: true, status: 'PAID' });
}));

r.get('/:id/status', ah(async (req, res) => {
  const p = await ownPayment(req, req.params.id);
  res.json({ status: p.status, failureReason: p.failureReason });
}));

// Invoice PDF – visible to the payer, the gym's admins (membership ledger) or super admins (SaaS ledger).
r.get('/invoices/:id/pdf', ah(async (req, res) => {
  const invoice = await prisma.invoice.findUnique({ where: { id: req.params.id }, include: { payment: true, gym: true } });
  if (!invoice) throw notFound('Invoice not found');
  const u = req.user;
  const allowed = invoice.payment.userId === u.id
    || (u.role === 'SUPER_ADMIN' && invoice.kind === 'SAAS')
    || (u.role === 'GYM_ADMIN' && u.gymId === invoice.gymId);
  if (!allowed) throw notFound('Invoice not found');
  res.header('Content-Type', 'application/pdf');
  res.header('Content-Disposition', `inline; filename="${invoice.number}.pdf"`);
  renderInvoicePdf(invoice, res);
}));

export default r;
