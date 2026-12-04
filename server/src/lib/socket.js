import { Server } from 'socket.io';
import { verifyAccessToken } from '../services/tokens.js';
import { env } from '../config/env.js';

let io = null;

export function initSocket(httpServer) {
  io = new Server(httpServer, { cors: { origin: env.clientUrls, credentials: true } });
  io.use((socket, next) => {
    try {
      const payload = verifyAccessToken(socket.handshake.auth?.token);
      socket.data.userId = payload.sub;
      socket.data.gymId = payload.gymId;
      socket.data.role = payload.role;
      next();
    } catch { next(new Error('unauthorized')); }
  });
  io.on('connection', (socket) => {
    socket.join(`user:${socket.data.userId}`);
    if (socket.data.gymId) socket.join(`gym:${socket.data.gymId}`);
    if (socket.data.role === 'SUPER_ADMIN') socket.join('platform');
  });
  return io;
}

export const emitToUser = (userId, event, payload) => io?.to(`user:${userId}`).emit(event, payload);
export const emitToGym = (gymId, event, payload) => io?.to(`gym:${gymId}`).emit(event, payload);
export const emitToPlatform = (event, payload) => io?.to('platform').emit(event, payload);
