import { Job } from "bullmq";

export interface HeavyJobResult {
  processed: true;
  steps: number;
  durationMs: number;
}

const DEFAULT_STEPS = 5;
const MAX_STEPS = 20;
const STEP_DURATION_MS = 200;

// Simula una carga pesada dividida en pasos.
// Payload: { steps?: number, fail?: boolean, failUntilAttempt?: number }
//  - fail: true            → falla siempre (demo de reintentos hasta DLQ).
//  - failUntilAttempt: N   → falla hasta el intento N, donde se recupera.
export async function processHeavyJob(job: Job): Promise<HeavyJobResult> {
  const currentAttempt = job.attemptsMade + 1;
  if (job.data?.fail === true) {
    throw new Error(`fallo simulado (intento ${currentAttempt})`);
  }
  const failUntilAttempt = Number(job.data?.failUntilAttempt ?? 0);
  if (failUntilAttempt > 0 && currentAttempt < failUntilAttempt) {
    throw new Error(`fallo simulado transitorio (intento ${currentAttempt}/${failUntilAttempt})`);
  }

  const steps = clampSteps(job.data?.steps);
  const start = Date.now();
  for (let i = 0; i < steps; i++) {
    await sleep(STEP_DURATION_MS);
    // Progress reporting: consultable por API/Bull Board mientras corre.
    await job.updateProgress(Math.round(((i + 1) / steps) * 100));
  }
  return { processed: true, steps, durationMs: Date.now() - start };
}

function clampSteps(value: unknown): number {
  const steps = Number(value ?? DEFAULT_STEPS);
  if (!Number.isFinite(steps) || steps < 1) return DEFAULT_STEPS;
  return Math.min(Math.floor(steps), MAX_STEPS);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
