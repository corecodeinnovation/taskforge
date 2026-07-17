import { Inject, Injectable, Logger } from "@nestjs/common";
import { JobsOptions, Queue } from "bullmq";
import { PrismaService } from "../persistence/prisma.service";
import { recordEnqueued } from "../persistence/job-records";
import { DLQ_QUEUE_TOKEN, HEAVY_QUEUE, HEAVY_QUEUE_TOKEN } from "../queues/queues.constants";
import { EnqueueJobDto } from "./dto/enqueue-job.dto";
import { ListJobsQueryDto } from "./dto/list-jobs.query.dto";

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
  progress: number | null;
  result: unknown;
}

export interface JobRecordItem {
  jobId: string;
  queue: string;
  name: string;
  state: string;
  priority: number | null;
  attemptsMade: number;
  failedReason: string | null;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
}

export interface JobRecordPage {
  total: number;
  limit: number;
  offset: number;
  items: JobRecordItem[];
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
  private readonly logger = new Logger(JobsService.name);

  constructor(
    @Inject(HEAVY_QUEUE_TOKEN) private readonly heavyQueue: Queue,
    @Inject(DLQ_QUEUE_TOKEN) private readonly dlqQueue: Queue,
    private readonly prisma: PrismaService,
  ) {}

  async enqueue(dto: EnqueueJobDto): Promise<EnqueuedJob> {
    // Las claves opcionales solo se incluyen si vienen en el request: un
    // `undefined` explícito pisaría los defaults de la cola en el merge
    // de defaultJobOptions (el job iría a la wait list sin prioridad).
    const opts: JobsOptions = { jobId: dto.idempotencyKey };
    if (dto.priority !== undefined) opts.priority = dto.priority;
    if (dto.delayMs !== undefined) opts.delay = dto.delayMs;
    const job = await this.heavyQueue.add(dto.name, dto.payload ?? {}, opts);
    const state = dto.delayMs !== undefined ? "delayed" : "queued";

    // Best-effort: el job ya está encolado en Redis; si Postgres está caído
    // se pierde histórico, no procesamiento.
    try {
      await recordEnqueued(this.prisma, {
        jobId: String(job.id),
        name: dto.name,
        state,
        priority: job.opts.priority ?? null,
        payload: dto.payload ?? {},
      });
    } catch (err) {
      this.logger.error(`no se pudo registrar el job ${job.id}: ${(err as Error).message}`);
    }
    return { jobId: String(job.id), queue: HEAVY_QUEUE, state };
  }

  async getJob(jobId: string): Promise<JobStatus | null> {
    const job = await this.heavyQueue.getJob(jobId);
    if (!job) {
      // Ya no está en Redis (limpieza/caída): puede quedar su copia en la
      // DLQ o el histórico persistido en Postgres.
      const dlqJob = await this.dlqQueue.getJob(jobId);
      if (dlqJob) {
        return { jobId, name: dlqJob.name, state: "dlq", priority: null, progress: null, result: null };
      }
      return this.getJobFromHistory(jobId);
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
      progress: typeof job.progress === "number" ? job.progress : null,
      result: job.returnvalue ?? null,
    };
  }

  async listJobs(query: ListJobsQueryDto): Promise<JobRecordPage> {
    const where = {
      ...(query.state !== undefined && { state: query.state }),
      ...(query.name !== undefined && { name: query.name }),
    };
    const [total, records] = await Promise.all([
      this.prisma.jobRecord.count({ where }),
      this.prisma.jobRecord.findMany({
        where,
        orderBy: { updatedAt: "desc" },
        take: query.limit,
        skip: query.offset,
      }),
    ]);
    return {
      total,
      limit: query.limit,
      offset: query.offset,
      items: records.map((r) => ({
        jobId: r.id,
        queue: r.queue,
        name: r.name,
        state: r.state,
        priority: r.priority,
        attemptsMade: r.attemptsMade,
        failedReason: r.failedReason,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
        finishedAt: r.finishedAt?.toISOString() ?? null,
      })),
    };
  }

  private async getJobFromHistory(jobId: string): Promise<JobStatus | null> {
    const record = await this.prisma.jobRecord.findUnique({ where: { id: jobId } });
    if (!record) return null;
    return {
      jobId: record.id,
      name: record.name,
      state: record.state,
      priority: record.priority,
      // El progreso es un dato vivo de Redis; el histórico no lo conserva.
      progress: record.state === "completed" ? 100 : null,
      result: record.result ?? null,
    };
  }
}
