import { Job } from "bullmq";

export interface HeavyJobResult {
  processed: true;
  steps: number;
  durationMs: number;
}

const DEFAULT_STEPS = 5;
const MAX_STEPS = 20;
const STEP_DURATION_MS = 200;

// Simula una carga pesada dividida en pasos (payload: { steps?: number }).
export async function processHeavyJob(job: Job): Promise<HeavyJobResult> {
  const steps = clampSteps(job.data?.steps);
  const start = Date.now();
  for (let i = 0; i < steps; i++) {
    await sleep(STEP_DURATION_MS);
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
