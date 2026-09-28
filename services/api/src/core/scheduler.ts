// In-process scheduler (MVP replacement for BullMQ). A job never overlaps
// itself; failures are logged by name only.
import { log } from './context.ts';

interface Job {
  name: string;
  ms: number;
  fn: () => Promise<void>;
  timer: NodeJS.Timeout | null;
  running: boolean;
}

const jobs = new Map<string, Job>();
let started = false;

async function run(job: Job): Promise<void> {
  if (job.running) return;
  job.running = true;
  try {
    await job.fn();
  } catch (error) {
    log().error({ job: job.name, err: { name: (error as Error).name, message: (error as Error).message } }, 'job_failed');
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
    const job: Job = { name, ms, fn, timer: null, running: false };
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
