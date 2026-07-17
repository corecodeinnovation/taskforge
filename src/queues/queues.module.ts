import { Inject, Module, OnApplicationShutdown } from "@nestjs/common";
import { Queue } from "bullmq";
import { HEAVY_QUEUE, HEAVY_QUEUE_TOKEN } from "./queues.constants";
import { createRedisConnection } from "./redis.connection";

@Module({
  providers: [
    {
      provide: HEAVY_QUEUE_TOKEN,
      useFactory: () => new Queue(HEAVY_QUEUE, { connection: createRedisConnection() }),
    },
  ],
  exports: [HEAVY_QUEUE_TOKEN],
})
export class QueuesModule implements OnApplicationShutdown {
  constructor(@Inject(HEAVY_QUEUE_TOKEN) private readonly heavyQueue: Queue) {}

  async onApplicationShutdown(): Promise<void> {
    await this.heavyQueue.close();
  }
}
