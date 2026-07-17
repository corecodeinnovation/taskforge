import { Module } from "@nestjs/common";
import { JobsModule } from "./jobs/jobs.module";
import { QueuesModule } from "./queues/queues.module";
import { SchedulesModule } from "./schedules/schedules.module";
// Previsto: StatusModule (estados en Postgres), BullBoardModule (UI).
@Module({ imports: [QueuesModule, JobsModule, SchedulesModule] })
export class AppModule {}
