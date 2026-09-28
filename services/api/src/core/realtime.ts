// Socket.IO on the API server (path /socket.io). Clients authenticate with the
// access token in the handshake (`auth: { token }`) and join user:<id>
// automatically. They join circle:<id> and bill:<id> with
// socket.emit('subscribe', { room }, ack); every room join and every module
// socket event is authorized on the server.
import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { authenticateToken, type AuthInfo } from './auth.ts';
import { log } from './context.ts';
import { canAccessBill, isActiveCircleMember } from './access.ts';

export type RoomAuthorizer = (userId: string, id: string) => Promise<boolean>;

export interface AuthedSocket extends Socket {
  data: { auth: AuthInfo };
}

let io: Server | null = null;
const authorizers = new Map<string, RoomAuthorizer>();
const socketHandlers: ((socket: AuthedSocket) => void)[] = [];

/** Registers who may join rooms "<kind>:<id>". */
export function registerRoomAuthorizer(kind: string, authorize: RoomAuthorizer): void {
  authorizers.set(kind, authorize);
}

/** Registers handlers for every authenticated socket (modules use FinlyModule.socket instead). */
export function onSocket(handler: (socket: AuthedSocket) => void): void {
  socketHandlers.push(handler);
}

registerRoomAuthorizer('circle', (userId, id) => isActiveCircleMember(userId, id));
registerRoomAuthorizer('bill', (userId, id) => canAccessBill(userId, id));

const ROOM_RE = /^([a-z_]+):([0-9a-f-]{36})$/;

export function attachRealtime(server: HttpServer, corsOrigins: string): Server {
  const origin = corsOrigins === '*' ? true : corsOrigins.split(',').map((o) => o.trim());
  io = new Server(server, { path: '/socket.io', cors: { origin, credentials: true }, serveClient: false });
  io.use(async (socket, next) => {
    const token = (socket.handshake.auth as { token?: unknown } | undefined)?.token;
    const auth = typeof token === 'string' ? await authenticateToken(token) : null;
    if (!auth) return next(new Error('unauthorized'));
    socket.data = { auth };
    next();
  });
  io.on('connection', (raw) => {
    const socket = raw as AuthedSocket;
    const { userId } = socket.data.auth;
    void socket.join(`user:${userId}`);
    socket.on('subscribe', async (payload: unknown, ack?: (res: { ok: boolean; error?: string }) => void) => {
      const room = typeof payload === 'object' && payload !== null ? (payload as { room?: unknown }).room : undefined;
      const match = typeof room === 'string' ? ROOM_RE.exec(room) : null;
      const authorize = match ? authorizers.get(match[1] ?? '') : undefined;
      if (!match || !authorize) return ack?.({ ok: false, error: 'invalid_room' });
      try {
        if (!(await authorize(userId, match[2] ?? ''))) return ack?.({ ok: false, error: 'forbidden' });
        await socket.join(room as string);
        ack?.({ ok: true });
      } catch {
        ack?.({ ok: false, error: 'internal_error' });
      }
    });
    socket.on('unsubscribe', (payload: unknown) => {
      const room = typeof payload === 'object' && payload !== null ? (payload as { room?: unknown }).room : undefined;
      if (typeof room === 'string' && room !== `user:${userId}`) void socket.leave(room);
    });
    for (const handler of socketHandlers) {
      try {
        handler(socket);
      } catch (error) {
        log().error({ err: { message: (error as Error).message } }, 'socket_handler_failed');
      }
    }
  });
  return io;
}

export async function closeRealtime(): Promise<void> {
  if (!io) return;
  const server = io;
  io = null;
  // Disconnect clients; Fastify closes the shared HTTP server itself.
  server.disconnectSockets(true);
  server.engine.close();
}

export function realtimeServer(): Server | null {
  return io;
}

/** Payloads must not contain full account numbers, captured raw text or other users' private data. */
export function emitToUser(userId: string, event: string, payload: unknown): void {
  io?.to(`user:${userId}`).emit(event, payload);
}

export function emitToCircle(circleId: string, event: string, payload: unknown): void {
  io?.to(`circle:${circleId}`).emit(event, payload);
}

export function emitToBill(billId: string, event: string, payload: unknown): void {
  io?.to(`bill:${billId}`).emit(event, payload);
}

/**
 * Tells clients to refetch TanStack Query keys, for example
 * invalidate({ userIds: [a, b], circleId }, [['bills', billId], ['debts']]).
 */
export function invalidate(target: { userIds?: readonly string[]; circleId?: string | null; billId?: string | null }, keys: readonly (readonly string[])[]): void {
  const payload = { keys };
  for (const userId of new Set(target.userIds ?? [])) emitToUser(userId, 'invalidate', payload);
  if (target.circleId) emitToCircle(target.circleId, 'invalidate', payload);
  if (target.billId) emitToBill(target.billId, 'invalidate', payload);
}
