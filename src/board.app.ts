import { createBullBoard } from "@bull-board/api";
import { BullMQAdapter } from "@bull-board/api/bullMQAdapter";
import { ExpressAdapter } from "@bull-board/express";
import { Queue } from "bullmq";
import express, { Express } from "express";

// Wiring del Bull Board como app express aparte de la API: la UI de colas es
// operativa/interna (tras VPN), no parte del contrato público del servicio.
export function createBoardApp(queues: Queue[]): Express {
  const serverAdapter = new ExpressAdapter();
  serverAdapter.setBasePath("/");
  createBullBoard({
    queues: queues.map((q) => new BullMQAdapter(q)),
    serverAdapter,
  });

  const app = express();
  app.use("/", serverAdapter.getRouter());
  return app;
}
