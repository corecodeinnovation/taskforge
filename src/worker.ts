// Worker independiente (proceso separado, escalable con --scale worker=N).
import { PrismaClient } from "@prisma/client";
import { Queue, Worker } from "bullmq";
import { moveToDlqIfExhausted } from "./jobs/dlq.handler";
import { processHeavyJob } from "./jobs/processors/heavy.processor";
import {
  recordJobActive,
  recordJobCompleted,
  recordJobDlq,
  recordJobFailed,
} from "./persistence/job-records";
import { exponentialBackoffWithJitter } from "./queues/backoff";
import { DLQ_QUEUE, HEAVY_QUEUE } from "./queues/queues.constants";
import { createRedisConnection } from "./queues/redis.connection";
import { retryConfigFromEnv } from "./queues/retry.config";

// TODO: progress reporting (feature 7).
const retryConfig = retryConfigFromEnv();
const dlqQueue = new Queue(DLQ_QUEUE, { connection: createRedisConnection() });
const prisma = new PrismaClient();

// Histórico en Postgres, best-effort: si Postgres cae se pierde registro,
// nunca procesamiento.
const persist = (op: Promise<void>, jobId: string | undefined) =>
  op.catch((err) => console.error(`no se pudo registrar job ${jobId}:`, err.message));

const concurrency = Number(process.env.WORKER_CONCURRENCY) || 4;

const worker = new Worker(HEAVY_QUEUE, processHeavyJob, {
  connection: createRedisConnection(),
  concurrency,
  settings: {
    backoffStrategy: (attemptsMade) => exponentialBackoffWithJitter(attemptsMade, retryConfig),
  },
});

worker.on("active", (job) => persist(recordJobActive(prisma, job), job.id));
worker.on("completed", (job) => {
  console.log(`job ${job.id} completado`);
  persist(recordJobCompleted(prisma, job, job.returnvalue), job.id);
});
worker.on("failed", (job, err) => {
  console.error(`job ${job?.id} falló (intento ${job?.attemptsMade}):`, err.message);
  if (!job) return;
  persist(recordJobFailed(prisma, job, err), job.id);
  moveToDlqIfExhausted(dlqQueue, job, err)
    .then((moved) => {
      if (!moved) return;
      console.error(`job ${job.id} agotó reintentos → dlq`);
      persist(recordJobDlq(prisma, job), job.id);
    })
    .catch((dlqErr) => console.error(`no se pudo mover job ${job.id} a dlq:`, dlqErr.message));
});

// Graceful shutdown: worker.close() espera a que termine el job en curso
// (sin tomar nuevos) antes de cerrar colas y Postgres. El guard evita que
// una segunda señal dispare un cierre en paralelo. Requiere que el
// stop_grace_period del compose supere la duración del job más largo.
let shuttingDown = false;
async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`${signal} recibido: cerrando worker (termina el job en curso)...`);
  await worker.close();
  await dlqQueue.close();
  await prisma.$disconnect();
  console.log("worker cerrado sin perder jobs");
  process.exit(0);
}
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
