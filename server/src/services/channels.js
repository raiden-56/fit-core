// Outbound channels. Each one only sends when its provider is configured in env;
// otherwise it logs and reports { sent: false, reason: 'not_configured' } – never pretends success.
import nodemailer from 'nodemailer';
import { env, integrations } from '../config/env.js';

let transporter = null;
function mailer() {
  if (!integrations.email) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtp.host, port: env.smtp.port, secure: env.smtp.port === 465,
      auth: env.smtp.user ? { user: env.smtp.user, pass: env.smtp.pass } : undefined,
    });
  }
  return transporter;
}

const shell = (title, body) => `<!doctype html><html><body style="margin:0;background:#F3F5F7;font-family:Inter,Arial,sans-serif">
<div style="max-width:560px;margin:24px auto;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #e5e7eb">
<div style="background:#101827;padding:20px 24px;color:#C6FF4D;font-weight:800;font-size:20px;letter-spacing:1px">FITCORE</div>
<div style="padding:24px;color:#101827"><h2 style="margin-top:0">${title}</h2><p style="line-height:1.6;color:#374151">${body.replace(/\n/g, '<br>')}</p></div>
<div style="padding:16px 24px;font-size:12px;color:#6b7280;border-top:1px solid #f1f5f9">You received this because you have a FITCORE account.</div></div></body></html>`;

export async function sendEmail({ to, subject, text, html }) {
  const t = mailer();
  if (!t || !to) { if (!process.env.VITEST) console.log(`[email:skipped] ${to} – ${subject}`); return { sent: false, reason: 'not_configured' }; }
  try {
    await t.sendMail({ from: env.smtp.from, to, subject, text, html: html || shell(subject, text || '') });
    return { sent: true };
  } catch (e) { console.error('[email:error]', e.message); return { sent: false, reason: e.message }; }
}

async function twilioSend(to, body, from) {
  const url = `https://api.twilio.com/2010-04-01/Accounts/${env.twilio.sid}/Messages.json`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`${env.twilio.sid}:${env.twilio.token}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ To: to, From: from, Body: body }),
  });
  if (!res.ok) throw new Error(`Twilio ${res.status}: ${await res.text()}`);
  return res.json();
}

const e164 = (phone) => { if (!phone) return null; const d = String(phone).replace(/\D/g, ''); return d.length === 10 ? `+91${d}` : `+${d}`; };

export async function sendSms(phone, body) {
  if (!integrations.sms || !phone) { if (!process.env.VITEST) console.log(`[sms:skipped] ${phone} – ${body.slice(0, 60)}`); return { sent: false, reason: 'not_configured' }; }
  try { await twilioSend(e164(phone), body, env.twilio.smsFrom); return { sent: true }; } catch (e) { console.error('[sms:error]', e.message); return { sent: false, reason: e.message }; }
}

export async function sendWhatsApp(phone, body) {
  if (!integrations.whatsapp || !phone) { if (!process.env.VITEST) console.log(`[whatsapp:skipped] ${phone} – ${body.slice(0, 60)}`); return { sent: false, reason: 'not_configured' }; }
  try { await twilioSend(`whatsapp:${e164(phone)}`, body, `whatsapp:${env.twilio.whatsappFrom}`); return { sent: true }; } catch (e) { console.error('[whatsapp:error]', e.message); return { sent: false, reason: e.message }; }
}
