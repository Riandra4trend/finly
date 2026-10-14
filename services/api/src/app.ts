// Builds the Fastify app: zod validation, CORS, multipart, problem+json
// errors, authentication, idempotency, Socket.IO and every registered module.
import type { Server } from 'node:http';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import Fastify, { LogController, type FastifyBaseLogger, type FastifyHttpOptions } from 'fastify';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Config } from './config.ts';
import { authenticationHook } from './core/auth.ts';
import { trustProxySetting } from './core/client-ip.ts';
import { parseCorsOrigins } from './core/cors.ts';
import { registerErrorHandlers } from './core/errors.ts';
import { MAX_FILE_BYTES } from './core/files.ts';
import { registerIdempotency } from './core/idempotency.ts';
import { createLogger, LOG_EVENT, type TLogger } from './core/logger.ts';
import type { App } from './core/module.ts';
import { attachRealtime, closeRealtime, onSocket } from './core/realtime.ts';
import { REQUEST_ID_HEADER, requestIdFrom } from './core/request-id.ts';
import { modules } from './modules/index.ts';

export interface BuildOptions {
  config: Config;
  /** Attach Socket.IO (off for inject-only tests). */
  realtime?: boolean;
  /** The process logger (main.ts), false to disable logging, or unset for a logger built from the config. */
  logger?: TLogger | false;
}

const ROBOTS_HEADER = 'x-robots-tag';
const ROBOTS_NOINDEX = 'noindex, nofollow';

/**
 * Request ids from cf-ray or x-request-id, proxy trust from TRUST_PROXY, and the
 * shared JSON logger (core/logger.ts). Fastify's own request lines are off: the
 * onResponse hook writes one request_completed line with the route pattern, never the raw URL.
 */
function serverOptions(options: BuildOptions): FastifyHttpOptions<Server, FastifyBaseLogger> {
  const common: FastifyHttpOptions<Server, FastifyBaseLogger> = {
    logController: new LogController({ disableRequestLogging: true }),
    genReqId: (request) => requestIdFrom(request.headers),
    bodyLimit: 2 * 1024 * 1024,
    trustProxy: trustProxySetting(options.config.TRUST_PROXY),
  };
  if (options.logger === false) return { ...common, logger: false };
  return { ...common, loggerInstance: options.logger ?? createLogger(options.config) };
}

export async function buildApp(options: BuildOptions): Promise<App> {
  const { config } = options;
  const app = Fastify(serverOptions(options)).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  app.addHook('onRequest', async (request, reply) => {
    reply.header(REQUEST_ID_HEADER, request.id);
    reply.header(ROBOTS_HEADER, ROBOTS_NOINDEX);
  });
  app.addHook('onResponse', async (request, reply) => {
    request.log.info({ req: request, res: reply, responseTime: Math.round(reply.elapsedTime) }, LOG_EVENT.REQUEST_COMPLETED);
  });

  const origins = parseCorsOrigins(config.CORS_ORIGINS);
  await app.register(cors, {
    origin: origins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['authorization', 'content-type', 'idempotency-key', 'if-match', 'x-step-up-token', 'x-installation-id', REQUEST_ID_HEADER],
    exposedHeaders: ['etag', 'retry-after', 'idempotent-replayed', REQUEST_ID_HEADER],
  });
  await app.register(multipart, { limits: { fileSize: MAX_FILE_BYTES, files: 5, fields: 20 } });

  registerErrorHandlers(app);
  app.addHook('onRequest', authenticationHook);
  registerIdempotency(app);

  for (const module of modules) {
    if (module.routes) await module.routes(app);
    if (module.socket) onSocket(module.socket);
  }

  if (options.realtime !== false) {
    attachRealtime(app.server, origins);
    app.addHook('onClose', async () => {
      await closeRealtime();
    });
  }
  return app;
}
