import { Inject, Injectable } from "@nestjs/common";
import { Queue } from "bullmq";
import { HEAVY_QUEUE, HEAVY_QUEUE_TOKEN } from "../queues/queues.constants";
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

// Estados públicos del ciclo de vida: queued → active → completed | failed | delayed.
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
  constructor(@Inject(HEAVY_QUEUE_TOKEN) private readonly heavyQueue: Queue) {}

  async enqueue(dto: EnqueueJobDto): Promise<EnqueuedJob> {
    const job = await this.heavyQueue.add(dto.name, dto.payload ?? {}, {
      jobId: dto.idempotencyKey,
    });
    return { jobId: String(job.id), queue: HEAVY_QUEUE, state: "queued" };
  }

  async getJob(jobId: string): Promise<JobStatus | null> {
    const job = await this.heavyQueue.getJob(jobId);
    if (!job) return null;
    const state = await job.getState();
    return {
      jobId: String(job.id),
      name: job.name,
      state: STATE_MAP[state] ?? state,
      result: job.returnvalue ?? null,
    };
  }
}
