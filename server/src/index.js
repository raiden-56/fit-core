import http from 'node:http';
import { createApp } from './app.js';
import { env, integrations } from './config/env.js';
import { initSocket } from './lib/socket.js';
import { startCron } from './jobs/automation.js';
import { paymentMode } from './services/payments.js';
import { prisma } from './lib/prisma.js';

const app = createApp();
const server = http.createServer(app);
initSocket(server);

server.listen(env.port, () => {
  console.log(`🚀 FITCORE API on http://localhost:${env.port}`);
  console.log(`   Payments: ${paymentMode()} | Email: ${integrations.email} | SMS: ${integrations.sms} | WhatsApp: ${integrations.whatsapp} | Uploads: ${integrations.cloudinary} | AI: ${integrations.ai ? 'claude' : 'rules engine'}`);
  if (env.enableCron) startCron();
});

const shutdown = async () => { server.close(); await prisma.$disconnect(); process.exit(0); };
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
