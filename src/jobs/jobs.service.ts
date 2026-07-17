import { Inject, Injectable } from "@nestjs/common";
import { JobsOptions, Queue } from "bullmq";
import { DLQ_QUEUE_TOKEN, HEAVY_QUEUE, HEAVY_QUEUE_TOKEN } from "../queues/queues.constants";
import { EnqueueJobDto } from "./dto/enqueue-job.dto";

export interface EnqueuedJob {
  jobId: string;
  queue: string;
  state: "queued" | "delayed";
}

export interface JobStatus {
  jobId: string;
  name: string;
  state: string;
  priority: number | null;
  result: unknown;
}

// Estados públicos del ciclo: queued → active → completed | failed | delayed | dlq.
const STATE_MAP: Record<string, string> = {
  waiting: "queued",
  "waiting-children": "queued",
  prioritized: "queued",
  delayed: "delayed",
  active: "active",
  completed: "completed",
  failed: "failed",
};

@Injectable()
export class JobsService {
  constructor(
    @Inject(HEAVY_QUEUE_TOKEN) private readonly heavyQueue: Queue,
    @Inject(DLQ_QUEUE_TOKEN) private readonly dlqQueue: Queue,
  ) {}

  async enqueue(dto: EnqueueJobDto): Promise<EnqueuedJob> {
    // Las claves opcionales solo se incluyen si vienen en el request: un
    // `undefined` explícito pisaría los defaults de la cola en el merge
    // de defaultJobOptions (el job iría a la wait list sin prioridad).
    const opts: JobsOptions = { jobId: dto.idempotencyKey };
    if (dto.priority !== undefined) opts.priority = dto.priority;
    if (dto.delayMs !== undefined) opts.delay = dto.delayMs;
    const job = await this.heavyQueue.add(dto.name, dto.payload ?? {}, opts);
    return {
      jobId: String(job.id),
      queue: HEAVY_QUEUE,
      state: dto.delayMs !== undefined ? "delayed" : "queued",
    };
  }

  async getJob(jobId: string): Promise<JobStatus | null> {
    const job = await this.heavyQueue.getJob(jobId);
    if (!job) {
      // Ya no está en heavy: puede haber quedado solo su copia en la DLQ.
      const dlqJob = await this.dlqQueue.getJob(jobId);
      if (!dlqJob) return null;
      return { jobId, name: dlqJob.name, state: "dlq", priority: null, result: null };
    }

    let state = STATE_MAP[await job.getState()] ?? "unknown";
    if (state === "failed" && (await this.dlqQueue.getJob(jobId))) {
      state = "dlq"; // agotó reintentos y fue movido a la Dead Letter Queue
    }
    return {
      jobId: String(job.id),
      name: job.name,
      state,
      priority: job.opts.priority ?? null,
      result: job.returnvalue ?? null,
    };
  }
}
