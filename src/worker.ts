// Worker independiente (proceso separado, escalable con --scale worker=N).
import { Worker } from "bullmq";

const connection = { url: process.env.REDIS_URL ?? "redis://localhost:6379" };

// TODO: idempotencia, progress reporting, timeouts, graceful shutdown.
const worker = new Worker(
  "heavy",
  async (job) => {
    console.log(`procesando job ${job.id} (prioridad ${job.opts.priority})`);
    // ... trabajo pesado ...
    return { done: true };
  },
  { connection: connection as any, concurrency: 4 },
);

worker.on("failed", (job, err) => console.error(`job ${job?.id} falló:`, err.message));

// Graceful shutdown: termina el job en curso antes de morir.
process.on("SIGTERM", async () => { await worker.close(); process.exit(0); });
