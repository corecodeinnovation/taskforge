import { Prisma, PrismaClient } from "@prisma/client";
import { Job } from "bullmq";
import { HEAVY_QUEUE } from "../queues/queues.constants";

// Escrituras del histórico de jobs en Postgres. Todas son upserts idempotentes
// por jobId: reprocesos, reenvíos y eventos duplicados no crean filas nuevas.
// Redis manda en el estado vivo; esto es el registro consultable que sobrevive.

type Db = Pick<PrismaClient, "jobRecord">;

export interface EnqueuedRecord {
  jobId: string;
  name: string;
  state: "queued" | "delayed";
  priority: number | null;
  payload: Record<string, unknown>;
}

export async function recordEnqueued(db: Db, r: EnqueuedRecord): Promise<void> {
  const payload = r.payload as Prisma.InputJsonValue;
  await db.jobRecord.upsert({
    where: { id: r.jobId },
    create: {
      id: r.jobId,
      queue: HEAVY_QUEUE,
      name: r.name,
      state: r.state,
      priority: r.priority,
      payload,
    },
    update: { state: r.state, priority: r.priority, payload },
  });
}

export async function recordJobActive(db: Db, job: Job): Promise<void> {
  await upsertFromJob(db, job, { state: "active", attemptsMade: job.attemptsMade });
}

export async function recordJobCompleted(db: Db, job: Job, result: unknown): Promise<void> {
  await upsertFromJob(db, job, {
    state: "completed",
    result: result as Prisma.InputJsonValue,
    attemptsMade: job.attemptsMade,
    finishedAt: new Date(),
  });
}

// Fallo intermedio (quedan reintentos) ⇒ el job vuelve en delayed; fallo final ⇒ failed.
export async function recordJobFailed(db: Db, job: Job, err: Error): Promise<void> {
  const willRetry = job.attemptsMade < (job.opts.attempts ?? 1);
  await upsertFromJob(db, job, {
    state: willRetry ? "delayed" : "failed",
    failedReason: err.message,
    attemptsMade: job.attemptsMade,
    finishedAt: willRetry ? null : new Date(),
  });
}

export async function recordJobDlq(db: Db, job: Job): Promise<void> {
  await upsertFromJob(db, job, { state: "dlq" });
}

interface RecordChanges {
  state: string;
  result?: Prisma.InputJsonValue;
  failedReason?: string;
  attemptsMade?: number;
  finishedAt?: Date | null;
}

// Upsert desde el job de BullMQ: los jobs que no pasaron por la API
// (ticks de cron) también quedan registrados.
async function upsertFromJob(db: Db, job: Job, changes: RecordChanges): Promise<void> {
  await db.jobRecord.upsert({
    where: { id: String(job.id) },
    create: {
      id: String(job.id),
      queue: HEAVY_QUEUE,
      name: job.name,
      priority: job.opts.priority ?? null,
      payload: job.data as Prisma.InputJsonValue,
      ...changes,
    },
    update: changes,
  });
}
