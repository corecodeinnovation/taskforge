import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { EnqueueJobDto } from "./dto/enqueue-job.dto";
import { ListJobsQueryDto } from "./dto/list-jobs.query.dto";
import { EnqueuedJob, JobRecordPage, JobStatus, JobsService } from "./jobs.service";

@Controller("jobs")
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  // Encola y responde de inmediato con el jobId; el procesamiento es del worker.
  @Post()
  @HttpCode(202)
  enqueue(@Body() dto: EnqueueJobDto): Promise<EnqueuedJob> {
    return this.jobs.enqueue(dto);
  }

  // Histórico persistido en Postgres (sobrevive a la limpieza de Redis).
  @Get()
  list(@Query() query: ListJobsQueryDto): Promise<JobRecordPage> {
    return this.jobs.listJobs(query);
  }

  @Get(":id")
  async getById(@Param("id") id: string): Promise<JobStatus> {
    const job = await this.jobs.getJob(id);
    if (!job) throw new NotFoundException(`job ${id} no existe`);
    return job;
  }
}
