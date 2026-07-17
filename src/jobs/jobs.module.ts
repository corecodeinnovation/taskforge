import { Module } from "@nestjs/common";
import { PersistenceModule } from "../persistence/persistence.module";
import { QueuesModule } from "../queues/queues.module";
import { JobsController } from "./jobs.controller";
import { JobsService } from "./jobs.service";

@Module({
  imports: [QueuesModule, PersistenceModule],
  controllers: [JobsController],
  providers: [JobsService],
})
export class JobsModule {}
