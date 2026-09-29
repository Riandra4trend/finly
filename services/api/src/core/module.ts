// Route modules. A module lives in src/modules/<name>/index.ts, default-exports
// defineModule({...}), and is registered with one line in src/modules/index.ts.
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { FastifyBaseLogger, FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { AuthedSocket } from './realtime.ts';

/** Fastify instance with zod schemas: `schema: { body, params, querystring, response }` are zod types. */
export type App = FastifyInstance<Server, IncomingMessage, ServerResponse, FastifyBaseLogger, ZodTypeProvider>;

export interface FinlyModule {
  /** Unique name, for example "bills". */
  name: string;
  /** Registers HTTP routes. Every route needs `preHandler: requireAuth` unless it is deliberately public. */
  routes?: (app: App) => void | Promise<void>;
  /** Registers handlers on each authenticated socket; authorize every event. */
  socket?: (socket: AuthedSocket) => void;
}

export function defineModule(module: FinlyModule): FinlyModule {
  return module;
}

/** Scheduled job, registered with one line in src/jobs/index.ts. */
export interface JobDefinition {
  name: string;
  everyMs: number;
  run: () => Promise<void>;
}

export function defineJob(job: JobDefinition): JobDefinition {
  return job;
}

/** Seed step, registered with one line in src/seed/index.ts. Must be idempotent. */
export interface SeedStep {
  name: string;
  run: () => Promise<void>;
}

export function defineSeed(step: SeedStep): SeedStep {
  return step;
}
