// In-process scheduler (MVP replacement for BullMQ). A job never overlaps
// itself. A failure is logged with its serialized cause; while a job keeps
// failing, only every FAILURE_LOG_EVERY-th consecutive failure is logged at
// error level (the rest at debug), and the first success after that logs
// job_recovered.
import { log } from './context.ts';
import { serializeError } from './log.ts';

const FAILURE_LOG_EVERY = 60;

interface Job {
  name: string;
  ms: number;
  fn: () => Promise<void>;
  timer: NodeJS.Timeout | null;
  running: boolean;
  failures: number;
}

const jobs = new Map<string, Job>();
let started = false;

async function run(job: Job): Promise<void> {
  if (job.running) return;
  job.running = true;
  try {
    await job.fn();
    if (job.failures > 0) log().info({ job: job.name, failures: job.failures }, 'job_recovered');
    job.failures = 0;
  } catch (error) {
    job.failures += 1;
    const fields = { job: job.name, consecutiveFailures: job.failures, err: serializeError(error) };
    if (job.failures === 1 || job.failures % FAILURE_LOG_EVERY === 0) log().error(fields, 'job_failed');
    else log().debug(fields, 'job_failed');
  } finally {
    job.running = false;
  }
}

function arm(job: Job): void {
  job.timer = setInterval(() => void run(job), job.ms);
  job.timer.unref();
}

export const scheduler = {
  /** Runs fn every `ms` milliseconds once the scheduler has started. */
  every(name: string, ms: number, fn: () => Promise<void>): void {
    if (jobs.has(name)) throw new Error(`job ${name} is already registered`);
    const job: Job = { name, ms, fn, timer: null, running: false, failures: 0 };
    jobs.set(name, job);
    if (started) arm(job);
  },
  start(): void {
    if (started) return;
    started = true;
    for (const job of jobs.values()) arm(job);
  },
  stop(): void {
    started = false;
    for (const job of jobs.values()) {
      if (job.timer) clearInterval(job.timer);
      job.timer = null;
    }
  },
  /** Runs a job immediately (tests, dev endpoints). */
  async runNow(name: string): Promise<void> {
    const job = jobs.get(name);
    if (!job) throw new Error(`unknown job ${name}`);
    await run(job);
  },
  names(): string[] {
    return [...jobs.keys()];
  },
};
