import { Job, Queue } from "bullmq";
import { notifyOps } from "../notifications/ops-notify";
import { HEAVY_QUEUE } from "../queues/queues.constants";

// Al agotarse los reintentos, el job se copia a la DLQ con el contexto del
// fallo (para inspección/replay manual) y se alerta a ops-notify-bot.
// Devuelve true solo si el job quedó en la DLQ.
export async function moveToDlqIfExhausted(
  dlqQueue: Queue,
  job: Job,
  err: Error,
): Promise<boolean> {
  const maxAttempts = job.opts.attempts ?? 1;
  if (job.attemptsMade < maxAttempts) return false; // aún quedan reintentos

  const entry = {
    originalQueue: HEAVY_QUEUE,
    jobId: String(job.id),
    name: job.name,
    payload: job.data,
    failedReason: err.message,
    attemptsMade: job.attemptsMade,
    failedAt: new Date().toISOString(),
  };
  // jobId = id original ⇒ mover el mismo job dos veces no duplica la entrada.
  await dlqQueue.add(job.name, entry, { jobId: String(job.id) });
  // Evento con el shape del schema de ops-notify-bot (tipo job_dlq).
  await notifyOps({
    type: "job_dlq",
    service: "taskforge",
    queue: HEAVY_QUEUE,
    jobId: entry.jobId,
    name: entry.name,
    failedReason: entry.failedReason,
    attemptsMade: entry.attemptsMade,
    failedAt: entry.failedAt,
  });
  return true;
}
