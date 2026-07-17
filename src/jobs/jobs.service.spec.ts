import { Queue } from "bullmq";
import { HEAVY_QUEUE } from "../queues/queues.constants";
import { JobsService } from "./jobs.service";

type QueueMock = jest.Mocked<Pick<Queue, "add" | "getJob">>;

describe("JobsService", () => {
  let heavyQueue: QueueMock;
  let dlqQueue: QueueMock;
  let service: JobsService;

  beforeEach(() => {
    heavyQueue = { add: jest.fn(), getJob: jest.fn() };
    dlqQueue = { add: jest.fn(), getJob: jest.fn().mockResolvedValue(undefined) };
    service = new JobsService(heavyQueue as unknown as Queue, dlqQueue as unknown as Queue);
  });

  it("encola y responde con el jobId de inmediato", async () => {
    heavyQueue.add.mockResolvedValue({ id: "42" } as never);

    const result = await service.enqueue({ name: "demo", payload: { steps: 3 } });

    expect(heavyQueue.add).toHaveBeenCalledWith("demo", { steps: 3 }, { jobId: undefined });
    expect(result).toEqual({ jobId: "42", queue: HEAVY_QUEUE, state: "queued" });
  });

  it("usa la clave idempotente como jobId (mismo id ⇒ no duplica)", async () => {
    heavyQueue.add.mockResolvedValue({ id: "pedido-99" } as never);

    const result = await service.enqueue({ name: "demo", idempotencyKey: "pedido-99" });

    expect(heavyQueue.add).toHaveBeenCalledWith("demo", {}, { jobId: "pedido-99" });
    expect(result.jobId).toBe("pedido-99");
  });

  it("devuelve null si el job no existe en ninguna cola", async () => {
    heavyQueue.getJob.mockResolvedValue(undefined as never);

    expect(await service.getJob("nope")).toBeNull();
  });

  it("mapea el estado interno de BullMQ al ciclo público", async () => {
    heavyQueue.getJob.mockResolvedValue({
      id: "42",
      name: "demo",
      returnvalue: null,
      getState: jest.fn().mockResolvedValue("waiting"),
    } as never);

    const status = await service.getJob("42");

    expect(status).toEqual({ jobId: "42", name: "demo", state: "queued", result: null });
  });

  it("reporta dlq cuando el job falló y existe su copia en la Dead Letter Queue", async () => {
    heavyQueue.getJob.mockResolvedValue({
      id: "42",
      name: "demo",
      returnvalue: null,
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

    expect(status).toEqual({ jobId: "42", name: "demo", state: "dlq", result: null });
  });
});
