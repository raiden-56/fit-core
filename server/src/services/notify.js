import { prisma } from '../lib/prisma.js';
import { emitToUser } from '../lib/socket.js';
import { sendEmail, sendSms, sendWhatsApp } from './channels.js';

const render = (tpl, vars) => tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vars[k] ?? '');

/**
 * Create an in-app notification (persisted + pushed over Socket.IO) and optionally fan out
 * to email / SMS / WhatsApp. `template` lets super admins customise copy via NotificationTemplate.
 */
export async function notify(userId, { type, title, body, link, gymId, channels = [], template, vars = {} }) {
  let finalTitle = title; let finalBody = body;
  if (template) {
    const t = await prisma.notificationTemplate.findFirst({ where: { key: template, isActive: true } });
    if (t) { finalTitle = render(t.subject || title, vars); finalBody = render(t.body, vars); }
  }
  const n = await prisma.notification.create({ data: { userId, type, title: finalTitle, body: finalBody, link, gymId } });
  emitToUser(userId, 'notification', n);
  if (channels.length) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, phone: true } });
    if (user) {
      if (channels.includes('EMAIL')) sendEmail({ to: user.email, subject: finalTitle, text: finalBody });
      if (channels.includes('SMS')) sendSms(user.phone, `${finalTitle}: ${finalBody}`);
      if (channels.includes('WHATSAPP')) sendWhatsApp(user.phone, `*${finalTitle}*\n${finalBody}`);
    }
  }
  return n;
}

export async function notifyMany(userIds, payload) {
  for (const id of [...new Set(userIds)]) await notify(id, payload);
}
