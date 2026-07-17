import { Inject, Module, OnApplicationShutdown } from "@nestjs/common";
import { Queue } from "bullmq";
import {
  DLQ_QUEUE,
  DLQ_QUEUE_TOKEN,
  HEAVY_QUEUE,
  HEAVY_QUEUE_TOKEN,
} from "./queues.constants";
import { QUEUE_CONFIGS } from "./queues.config";
import { createRedisConnection } from "./redis.connection";
import { retryConfigFromEnv } from "./retry.config";

@Module({
  providers: [
    {
      provide: HEAVY_QUEUE_TOKEN,
      useFactory: () =>
        new Queue(HEAVY_QUEUE, {
          connection: createRedisConnection(),
          defaultJobOptions: {
            attempts: retryConfigFromEnv().attempts,
            // "custom" delega el cálculo del delay en el backoffStrategy del worker.
            backoff: { type: "custom" },
            // Prioridad por cola: default para los jobs que no traen la suya.
            priority: QUEUE_CONFIGS[HEAVY_QUEUE].defaultPriority,
          },
        }),
    },
    {
      provide: DLQ_QUEUE_TOKEN,
      useFactory: () => new Queue(DLQ_QUEUE, { connection: createRedisConnection() }),
    },
  ],
  exports: [HEAVY_QUEUE_TOKEN, DLQ_QUEUE_TOKEN],
})
export class QueuesModule implements OnApplicationShutdown {
  constructor(
    @Inject(HEAVY_QUEUE_TOKEN) private readonly heavyQueue: Queue,
    @Inject(DLQ_QUEUE_TOKEN) private readonly dlqQueue: Queue,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await Promise.all([this.heavyQueue.close(), this.dlqQueue.close()]);
  }
}
