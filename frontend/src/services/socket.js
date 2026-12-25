import { io } from 'socket.io-client';
import { API_BASE } from '../config/env';

export function createReviewSocket(token) {
  return io(API_BASE, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
    timeout: 15000,
  });
}
