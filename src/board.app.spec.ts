import { AddressInfo } from "node:net";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import { createBoardApp } from "./board.app";
import { DLQ_QUEUE, HEAVY_QUEUE } from "./queues/queues.constants";

// lazyConnect: el spec no necesita un Redis real — la raíz del board es
// estática y la conexión queda sin abrir.
const lazyQueue = (name: string) =>
  new Queue(name, {
    connection: new IORedis("redis://localhost:6379", {
      lazyConnect: true,
      maxRetriesPerRequest: null,
    }),
  });

describe("createBoardApp", () => {
  it("sirve la UI del board sobre las colas heavy y dlq", async () => {
    const queues = [lazyQueue(HEAVY_QUEUE), lazyQueue(DLQ_QUEUE)];
    const app = createBoardApp(queues);
    const server = app.listen(0);
    const port = (server.address() as AddressInfo).port;

    try {
      const res = await fetch(`http://127.0.0.1:${port}/`);
      expect(res.status).toBe(200);
      expect(await res.text()).toContain("<!DOCTYPE html>");
    } finally {
      await new Promise((resolve) => server.close(resolve));
      await Promise.all(queues.map((q) => q.close()));
    }
  });
});
