import { Module } from "@nestjs/common";
import { QueuesModule } from "../queues/queues.module";
import { JobsController } from "./jobs.controller";
import { JobsService } from "./jobs.service";

@Module({
  imports: [QueuesModule],
  controllers: [JobsController],
  providers: [JobsService],
})
export class JobsModule {}
