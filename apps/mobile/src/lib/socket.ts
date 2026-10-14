// Realtime: one Socket.IO connection per signed-in session (path /socket.io on
// the API origin, access token in the handshake). The server puts the socket
// in room user:<id>; screens join circle:<id> and bill:<id> with useRoom().
//
//   useRoom('bill', billId);
//   useSocketEvent('bill.updated', (e) => queryClient.invalidateQueries(...));
//
// Room protocol (services/api/src/core/realtime.ts): emit 'subscribe' / 'unsubscribe' with { room } and an
// ack callback ({ ok: boolean }). The server authorises every join.
import { useEffect, useEffectEvent } from 'react';
import { io, type Socket } from 'socket.io-client';

import { API_URL, API_URL_ISSUE } from '@/config';
import { api } from '@/lib/api';
import { log } from '@/lib/log';
import { LOG_EVENT } from '@/lib/logEvent';
import { useAuthStore } from '@/stores/auth';

let socket: Socket | null = null;
const joinedRooms = new Map<string, number>();

export function getSocket(): Socket {
  if (!socket) {
    socket = io(API_URL, {
      path: '/socket.io',
      transports: ['websocket'],
      autoConnect: false,
      auth: (cb) => cb({ token: useAuthStore.getState().tokens?.accessToken ?? '' }),
    });
    // Rejoin rooms after a reconnect; the server forgets them.
    socket.on('connect', () => {
      for (const room of joinedRooms.keys()) socket?.emit('subscribe', { room });
    });
    // An expired access token: refresh once, then reconnect with the new one.
    socket.on('connect_error', (error) => {
      if (!/unauth|jwt|token/i.test(error.message)) {
        // Socket.IO retries on its own, so a down API repeats this line: debug only (the status banner covers it).
        log.debug(LOG_EVENT.SOCKET_CONNECT_FAILED, { errorName: error.name });
        return;
      }
      void api.refresh().then((ok) => {
        if (ok && useAuthStore.getState().status === 'signedIn') socket?.connect();
      });
    });
  }
  return socket;
}

export function connectSocket(): void {
  // A release build without a valid API URL has nowhere to connect (reported once by useApiStatusMonitor).
  if (API_URL_ISSUE !== null) return;
  const s = getSocket();
  if (!s.connected) s.connect();
}

export function disconnectSocket(): void {
  joinedRooms.clear();
  socket?.disconnect();
}

export type RoomKind = 'circle' | 'bill';

/** Joins circle:<id> or bill:<id> while the component is mounted. */
export function useRoom(kind: RoomKind, id: string | null | undefined): void {
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  useEffect(() => {
    if (!signedIn || !id) return undefined;
    const room = `${kind}:${id}`;
    const s = getSocket();
    const count = joinedRooms.get(room) ?? 0;
    joinedRooms.set(room, count + 1);
    if (count === 0 && s.connected) s.emit('subscribe', { room });
    return () => {
      const left = (joinedRooms.get(room) ?? 1) - 1;
      if (left <= 0) {
        joinedRooms.delete(room);
        if (s.connected) s.emit('unsubscribe', { room });
      } else joinedRooms.set(room, left);
    };
  }, [kind, id, signedIn]);
}

/** Subscribes to a server event while mounted. The handler may change between renders. */
export function useSocketEvent<T = unknown>(event: string, handler: (payload: T) => void): void {
  const onEvent = useEffectEvent(handler);
  useEffect(() => {
    const s = getSocket();
    const listener = (payload: T) => onEvent(payload);
    s.on(event, listener);
    return () => {
      s.off(event, listener);
    };
  }, [event]);
}
