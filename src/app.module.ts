import { Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module";
import { JobsModule } from "./jobs/jobs.module";
import { QueuesModule } from "./queues/queues.module";
import { SchedulesModule } from "./schedules/schedules.module";

@Module({ imports: [AuthModule, QueuesModule, JobsModule, SchedulesModule] })
export class AppModule {}
