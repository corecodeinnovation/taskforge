import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Post,
} from "@nestjs/common";
import { EnqueueJobDto } from "./dto/enqueue-job.dto";
import { EnqueuedJob, JobStatus, JobsService } from "./jobs.service";

@Controller("jobs")
export class JobsController {
  constructor(private readonly jobs: JobsService) {}

  // Encola y responde de inmediato con el jobId; el procesamiento es del worker.
  @Post()
  @HttpCode(202)
  enqueue(@Body() dto: EnqueueJobDto): Promise<EnqueuedJob> {
    return this.jobs.enqueue(dto);
  }

  @Get(":id")
  async getById(@Param("id") id: string): Promise<JobStatus> {
    const job = await this.jobs.getJob(id);
    if (!job) throw new NotFoundException(`job ${id} no existe`);
    return job;
  }
}
