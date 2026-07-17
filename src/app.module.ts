import { Module } from "@nestjs/common";
import { JobsModule } from "./jobs/jobs.module";
import { QueuesModule } from "./queues/queues.module";
// Previsto: StatusModule (estados en Postgres), BullBoardModule (UI).
@Module({ imports: [QueuesModule, JobsModule] })
export class AppModule {}
