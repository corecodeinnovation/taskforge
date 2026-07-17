// Bull Board — proceso propio (slot 3006 del host), interno / tras VPN.
import { Queue } from "bullmq";
import { createBoardApp } from "./board.app";
import { DLQ_QUEUE, HEAVY_QUEUE } from "./queues/queues.constants";
import { createRedisConnection } from "./queues/redis.connection";

const queues = [HEAVY_QUEUE, DLQ_QUEUE].map(
  (name) => new Queue(name, { connection: createRedisConnection() }),
);

const app = createBoardApp(queues);
const server = app.listen(process.env.PORT ?? 3000, () => {
  console.log("bull board escuchando");
});

// Graceful shutdown: cierra el server HTTP y las conexiones de las colas.
async function shutdown(): Promise<void> {
  await new Promise((resolve) => server.close(resolve));
  await Promise.all(queues.map((q) => q.close()));
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
