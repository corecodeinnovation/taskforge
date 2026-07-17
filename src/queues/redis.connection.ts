import IORedis from "ioredis";

// maxRetriesPerRequest: null es requisito de BullMQ para conexiones bloqueantes.
export function createRedisConnection(): IORedis {
  return new IORedis(process.env.REDIS_URL ?? "redis://localhost:6379", {
    maxRetriesPerRequest: null,
  });
}
