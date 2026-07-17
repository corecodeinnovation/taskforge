import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { JobsOptions, Queue } from "bullmq";
import { HEAVY_QUEUE, HEAVY_QUEUE_TOKEN } from "../queues/queues.constants";
import { UpsertScheduleDto } from "./dto/upsert-schedule.dto";

export interface ScheduleInfo {
  id: string;
  name: string;
  pattern: string | null;
  everyMs: number | null;
  next: string | null;
}

// Cron/intervalos sobre Job Schedulers de BullMQ: cada scheduler es un
// productor que encola una instancia del job en cada tick. El upsert por id
// es idempotente: re-crear el mismo schedule lo actualiza, no lo duplica.
@Injectable()
export class SchedulesService {
  constructor(@Inject(HEAVY_QUEUE_TOKEN) private readonly heavyQueue: Queue) {}

  async upsert(id: string, dto: UpsertScheduleDto): Promise<ScheduleInfo> {
    if (!dto.pattern === !dto.everyMs) {
      throw new BadRequestException("declarar exactamente uno: pattern (cron) o everyMs");
    }

    const opts: JobsOptions = {};
    if (dto.priority !== undefined) opts.priority = dto.priority;
    try {
      await this.heavyQueue.upsertJobScheduler(
        id,
        dto.pattern ? { pattern: dto.pattern } : { every: dto.everyMs },
        { name: dto.name, data: dto.payload ?? {}, opts },
      );
    } catch (err) {
      // cron-parser rechaza el pattern inválido al calcular el próximo tick.
      throw new BadRequestException(`schedule inválido: ${(err as Error).message}`);
    }
    const schedules = await this.list();
    return schedules.find((s) => s.id === id) as ScheduleInfo;
  }

  async list(): Promise<ScheduleInfo[]> {
    const schedulers = await this.heavyQueue.getJobSchedulers(0, -1, true);
    return schedulers.map((s) => ({
      id: String(s.key),
      name: s.name ?? "",
      pattern: s.pattern ?? null,
      everyMs: s.every ? Number(s.every) : null,
      next: s.next ? new Date(s.next).toISOString() : null,
    }));
  }

  async remove(id: string): Promise<boolean> {
    return this.heavyQueue.removeJobScheduler(id);
  }

  queueName(): string {
    return HEAVY_QUEUE;
  }
}
