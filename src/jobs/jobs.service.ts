import { Inject, Injectable } from "@nestjs/common";
import { Queue } from "bullmq";
import { DLQ_QUEUE_TOKEN, HEAVY_QUEUE, HEAVY_QUEUE_TOKEN } from "../queues/queues.constants";
import { EnqueueJobDto } from "./dto/enqueue-job.dto";

export interface EnqueuedJob {
  jobId: string;
  queue: string;
  state: "queued";
}

export interface JobStatus {
  jobId: string;
  name: string;
  state: string;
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
    const job = await this.heavyQueue.add(dto.name, dto.payload ?? {}, {
      jobId: dto.idempotencyKey,
    });
    return { jobId: String(job.id), queue: HEAVY_QUEUE, state: "queued" };
  }

  async getJob(jobId: string): Promise<JobStatus | null> {
    const job = await this.heavyQueue.getJob(jobId);
    if (!job) {
      // Ya no está en heavy: puede haber quedado solo su copia en la DLQ.
      const dlqJob = await this.dlqQueue.getJob(jobId);
      if (!dlqJob) return null;
      return { jobId, name: dlqJob.name, state: "dlq", result: null };
    }

    let state = STATE_MAP[await job.getState()] ?? "unknown";
    if (state === "failed" && (await this.dlqQueue.getJob(jobId))) {
      state = "dlq"; // agotó reintentos y fue movido a la Dead Letter Queue
    }
    return {
      jobId: String(job.id),
      name: job.name,
      state,
      result: job.returnvalue ?? null,
    };
  }
}
