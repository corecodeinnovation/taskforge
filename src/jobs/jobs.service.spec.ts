import { Queue } from "bullmq";
import { PrismaService } from "../persistence/prisma.service";
import { HEAVY_QUEUE } from "../queues/queues.constants";
import { JobsService } from "./jobs.service";

type QueueMock = jest.Mocked<Pick<Queue, "add" | "getJob">>;

interface PrismaMock {
  jobRecord: {
    upsert: jest.Mock;
    findUnique: jest.Mock;
    findMany: jest.Mock;
    count: jest.Mock;
  };
}

describe("JobsService", () => {
  let heavyQueue: QueueMock;
  let dlqQueue: QueueMock;
  let prisma: PrismaMock;
  let service: JobsService;

  beforeEach(() => {
    heavyQueue = { add: jest.fn(), getJob: jest.fn() };
    dlqQueue = { add: jest.fn(), getJob: jest.fn().mockResolvedValue(undefined) };
    prisma = {
      jobRecord: {
        upsert: jest.fn().mockResolvedValue({}),
        findUnique: jest.fn().mockResolvedValue(null),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    service = new JobsService(
      heavyQueue as unknown as Queue,
      dlqQueue as unknown as Queue,
      prisma as unknown as PrismaService,
    );
  });

  it("encola y responde con el jobId de inmediato", async () => {
    heavyQueue.add.mockResolvedValue({ id: "42", opts: {} } as never);

    const result = await service.enqueue({ name: "demo", payload: { steps: 3 } });

    // Sin priority en el request no debe ir la clave: un undefined explícito
    // pisaría el default de la cola en el merge de defaultJobOptions.
    expect(heavyQueue.add).toHaveBeenCalledWith("demo", { steps: 3 }, { jobId: undefined });
    expect(result).toEqual({ jobId: "42", queue: HEAVY_QUEUE, state: "queued" });
  });

  it("pasa la prioridad por job a BullMQ (1 = más urgente)", async () => {
    heavyQueue.add.mockResolvedValue({ id: "42", opts: {} } as never);

    await service.enqueue({ name: "demo", priority: 1 });

    expect(heavyQueue.add).toHaveBeenCalledWith("demo", {}, { jobId: undefined, priority: 1 });
  });

  it("encola delayed jobs con delayMs y lo refleja en el estado", async () => {
    heavyQueue.add.mockResolvedValue({ id: "42", opts: {} } as never);

    const result = await service.enqueue({ name: "demo", delayMs: 5000 });

    expect(heavyQueue.add).toHaveBeenCalledWith("demo", {}, { jobId: undefined, delay: 5000 });
    expect(result.state).toBe("delayed");
  });

  it("no incluye la clave priority cuando el request no la trae", async () => {
    heavyQueue.add.mockResolvedValue({ id: "42", opts: {} } as never);

    await service.enqueue({ name: "demo" });

    const opts = heavyQueue.add.mock.calls[0][2];
    expect(opts && "priority" in opts).toBe(false);
  });

  it("usa la clave idempotente como jobId (mismo id ⇒ no duplica)", async () => {
    heavyQueue.add.mockResolvedValue({ id: "pedido-99", opts: {} } as never);

    const result = await service.enqueue({ name: "demo", idempotencyKey: "pedido-99" });

    expect(heavyQueue.add).toHaveBeenCalledWith("demo", {}, { jobId: "pedido-99" });
    expect(result.jobId).toBe("pedido-99");
  });

  it("registra el histórico en Postgres al encolar", async () => {
    heavyQueue.add.mockResolvedValue({ id: "42", opts: { priority: 5 } } as never);

    await service.enqueue({ name: "demo", payload: { steps: 1 } });

    expect(prisma.jobRecord.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "42" } }),
    );
  });

  it("el encolado sobrevive si Postgres está caído (best-effort)", async () => {
    heavyQueue.add.mockResolvedValue({ id: "42", opts: {} } as never);
    prisma.jobRecord.upsert.mockRejectedValue(new Error("pg caído"));

    const result = await service.enqueue({ name: "demo" });

    expect(result.jobId).toBe("42");
  });

  it("devuelve null si el job no existe en ninguna cola ni en el histórico", async () => {
    heavyQueue.getJob.mockResolvedValue(undefined as never);

    expect(await service.getJob("nope")).toBeNull();
  });

  it("cae al histórico de Postgres cuando el job ya no está en Redis", async () => {
    heavyQueue.getJob.mockResolvedValue(undefined as never);
    prisma.jobRecord.findUnique.mockResolvedValue({
      id: "42",
      name: "demo",
      state: "completed",
      priority: 5,
      result: { processed: true },
    });

    const status = await service.getJob("42");

    expect(status).toEqual({
      jobId: "42",
      name: "demo",
      state: "completed",
      priority: 5,
      progress: 100,
      result: { processed: true },
    });
  });

  it("lista el histórico con filtros y paginación", async () => {
    prisma.jobRecord.count.mockResolvedValue(1);
    prisma.jobRecord.findMany.mockResolvedValue([
      {
        id: "42",
        queue: "heavy",
        name: "demo",
        state: "completed",
        priority: 5,
        attemptsMade: 1,
        failedReason: null,
        createdAt: new Date("2026-07-17T00:00:00Z"),
        updatedAt: new Date("2026-07-17T00:00:01Z"),
        finishedAt: new Date("2026-07-17T00:00:01Z"),
      },
    ]);

    const page = await service.listJobs({ state: "completed", limit: 10, offset: 0 });

    expect(prisma.jobRecord.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { state: "completed" },
        orderBy: { updatedAt: "desc" },
        take: 10,
        skip: 0,
      }),
    );
    expect(page.total).toBe(1);
    expect(page.items[0]).toMatchObject({ jobId: "42", state: "completed", attemptsMade: 1 });
  });

  it("mapea el estado interno de BullMQ al ciclo público", async () => {
    heavyQueue.getJob.mockResolvedValue({
      id: "42",
      name: "demo",
      returnvalue: null,
      opts: { priority: 5 },
      getState: jest.fn().mockResolvedValue("waiting"),
    } as never);

    const status = await service.getJob("42");

    expect(status).toEqual({
      jobId: "42",
      name: "demo",
      state: "queued",
      priority: 5,
      progress: null,
      result: null,
    });
  });

  it("expone el progreso del job mientras corre", async () => {
    heavyQueue.getJob.mockResolvedValue({
      id: "42",
      name: "demo",
      returnvalue: null,
      progress: 60,
      opts: { priority: 5 },
      getState: jest.fn().mockResolvedValue("active"),
    } as never);

    const status = await service.getJob("42");

    expect(status).toMatchObject({ state: "active", progress: 60 });
  });

  it("reporta dlq cuando el job falló y existe su copia en la Dead Letter Queue", async () => {
    heavyQueue.getJob.mockResolvedValue({
      id: "42",
      name: "demo",
      returnvalue: null,
      opts: {},
      getState: jest.fn().mockResolvedValue("failed"),
    } as never);
    dlqQueue.getJob.mockResolvedValue({ id: "42", name: "demo" } as never);

    const status = await service.getJob("42");

    expect(status?.state).toBe("dlq");
  });

  it("reporta dlq cuando solo queda la copia en la DLQ", async () => {
    heavyQueue.getJob.mockResolvedValue(undefined as never);
    dlqQueue.getJob.mockResolvedValue({ id: "42", name: "demo" } as never);

    const status = await service.getJob("42");

    expect(status).toEqual({
      jobId: "42",
      name: "demo",
      state: "dlq",
      priority: null,
      progress: null,
      result: null,
    });
  });
});
