import { io, Socket } from 'socket.io-client';
import type { DatabaseSnapshot, TingNotification } from '@/types/database';
import { logJson } from './logger';

export interface StateUpdatedPayload {
  snapshot: DatabaseSnapshot;
  actionType?: string;
  tingAlert?: TingNotification | null;
  timestamp?: string;
}

interface SocketCallbacks {
  onConnect: () => void;
  onDisconnect: () => void;
  onStateUpdated: (payload: StateUpdatedPayload) => void;
}

let activeSocket: Socket | null = null;
let activeUrl: string | null = null;
let activeToken: string | null = null;

export const socketService = {
  connect(baseUrl: string, callbacks: SocketCallbacks, authToken: string | null = null): void {
    const cleanUrl = baseUrl.replace(/\/+$/, '');
    const cleanToken = authToken || null;
    if (activeSocket && activeUrl === cleanUrl && activeToken === cleanToken) {
      if (!activeSocket.connected) {
        activeSocket.connect();
      }
      return;
    }

    this.disconnect();
    activeUrl = cleanUrl;
    activeToken = cleanToken;

    const socket = io(cleanUrl, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      auth: cleanToken ? { token: cleanToken } : { role: 'GuestQR' },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 15000,
      timeout: 25000,
    });

    socket.on('connect', () => {
      logJson('INFO', 'Socket.IO connected', { baseUrl: cleanUrl, socketId: socket.id });
      callbacks.onConnect();
    });

    socket.on('disconnect', (reason) => {
      logJson('WARN', 'Socket.IO disconnected', { baseUrl: cleanUrl, reason });
      callbacks.onDisconnect();
    });

    socket.on('connect_error', (err) => {
      logJson('WARN', 'Socket.IO connect_error', {
        baseUrl: cleanUrl,
        error: err.message,
      });
    });

    socket.on('acrms:state_updated', (payload: StateUpdatedPayload) => {
      if (payload?.snapshot?.tbl_ban) {
        callbacks.onStateUpdated(payload);
      }
    });

    activeSocket = socket;
  },

  disconnect(): void {
    if (activeSocket) {
      activeSocket.removeAllListeners();
      activeSocket.disconnect();
      activeSocket = null;
      activeUrl = null;
      activeToken = null;
    }
  },

  isConnected(): boolean {
    return Boolean(activeSocket?.connected);
  },
};
