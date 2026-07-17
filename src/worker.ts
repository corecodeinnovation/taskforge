// Worker independiente (proceso separado, escalable con --scale worker=N).
import { Queue, Worker } from "bullmq";
import { moveToDlqIfExhausted } from "./jobs/dlq.handler";
import { processHeavyJob } from "./jobs/processors/heavy.processor";
import { exponentialBackoffWithJitter } from "./queues/backoff";
import { DLQ_QUEUE, HEAVY_QUEUE } from "./queues/queues.constants";
import { createRedisConnection } from "./queues/redis.connection";
import { retryConfigFromEnv } from "./queues/retry.config";

// TODO: progress reporting (feature 7).
const retryConfig = retryConfigFromEnv();
const dlqQueue = new Queue(DLQ_QUEUE, { connection: createRedisConnection() });

const concurrency = Number(process.env.WORKER_CONCURRENCY) || 4;

const worker = new Worker(HEAVY_QUEUE, processHeavyJob, {
  connection: createRedisConnection(),
  concurrency,
  settings: {
    backoffStrategy: (attemptsMade) => exponentialBackoffWithJitter(attemptsMade, retryConfig),
  },
});

worker.on("completed", (job) => console.log(`job ${job.id} completado`));
worker.on("failed", (job, err) => {
  console.error(`job ${job?.id} falló (intento ${job?.attemptsMade}):`, err.message);
  if (!job) return;
  moveToDlqIfExhausted(dlqQueue, job, err)
    .then((moved) => moved && console.error(`job ${job.id} agotó reintentos → dlq`))
    .catch((dlqErr) => console.error(`no se pudo mover job ${job.id} a dlq:`, dlqErr.message));
});

// Graceful shutdown: termina el job en curso antes de morir.
async function shutdown(): Promise<void> {
  await worker.close();
  await dlqQueue.close();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
