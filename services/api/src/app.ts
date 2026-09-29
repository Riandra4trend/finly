// Builds the Fastify app: zod validation, CORS, multipart, problem+json
// errors, authentication, idempotency, Socket.IO and every registered module.
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import Fastify, { type FastifyServerOptions } from 'fastify';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import type { Config } from './config.ts';
import { authenticationHook } from './core/auth.ts';
import { registerErrorHandlers } from './core/errors.ts';
import { MAX_FILE_BYTES } from './core/files.ts';
import { registerIdempotency } from './core/idempotency.ts';
import type { App } from './core/module.ts';
import { attachRealtime, closeRealtime, onSocket } from './core/realtime.ts';
import { modules } from './modules/index.ts';

export interface BuildOptions {
  config: Config;
  /** Attach Socket.IO (off for inject-only tests). */
  realtime?: boolean;
  /** Pass a logger config, or false to disable. */
  logger?: FastifyServerOptions['logger'];
}

/** Logs the route pattern (never raw URLs, which can carry bearer tokens), method, status and timing. */
function loggerOptions(config: Config): FastifyServerOptions['logger'] {
  const pretty = config.NODE_ENV === 'development' && process.stdout.isTTY;
  return {
    level: config.LOG_LEVEL,
    redact: { paths: ['req.headers.authorization', 'req.headers["x-step-up-token"]', 'req.headers.cookie'], remove: true },
    serializers: {
      req(req: { method: string; routeOptions?: { url?: string }; url: string; id: string }) {
        return { id: req.id, method: req.method, route: req.routeOptions?.url ?? 'unmatched' };
      },
      res(res: { statusCode: number }) {
        return { statusCode: res.statusCode };
      },
    },
    ...(pretty ? { transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } } : {}),
  };
}

export async function buildApp(options: BuildOptions): Promise<App> {
  const { config } = options;
  const app = Fastify({
    logger: options.logger ?? loggerOptions(config),
    bodyLimit: 2 * 1024 * 1024,
    trustProxy: true,
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const origins = config.CORS_ORIGINS === '*' ? true : config.CORS_ORIGINS.split(',').map((o) => o.trim());
  await app.register(cors, {
    origin: origins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['authorization', 'content-type', 'idempotency-key', 'if-match', 'x-step-up-token', 'x-installation-id'],
    exposedHeaders: ['etag', 'retry-after', 'idempotent-replayed'],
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
    attachRealtime(app.server, config.CORS_ORIGINS);
    app.addHook('onClose', async () => {
      await closeRealtime();
    });
  }
  return app;
}
