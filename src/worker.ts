// Worker independiente (proceso separado, escalable con --scale worker=N).
import { Worker } from "bullmq";
import { processHeavyJob } from "./jobs/processors/heavy.processor";
import { HEAVY_QUEUE } from "./queues/queues.constants";
import { createRedisConnection } from "./queues/redis.connection";

// TODO: reintentos+DLQ, progress reporting (features 2 y 7).
const worker = new Worker(HEAVY_QUEUE, processHeavyJob, {
  connection: createRedisConnection(),
  concurrency: 4,
});

worker.on("completed", (job) => console.log(`job ${job.id} completado`));
worker.on("failed", (job, err) => console.error(`job ${job?.id} falló:`, err.message));

// Graceful shutdown: termina el job en curso antes de morir.
async function shutdown(): Promise<void> {
  await worker.close();
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
