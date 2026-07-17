import { Queue } from "bullmq";
import { HEAVY_QUEUE } from "../queues/queues.constants";
import { JobsService } from "./jobs.service";

describe("JobsService", () => {
  let queue: jest.Mocked<Pick<Queue, "add" | "getJob">>;
  let service: JobsService;

  beforeEach(() => {
    queue = { add: jest.fn(), getJob: jest.fn() };
    service = new JobsService(queue as unknown as Queue);
  });

  it("encola y responde con el jobId de inmediato", async () => {
    queue.add.mockResolvedValue({ id: "42" } as never);

    const result = await service.enqueue({ name: "demo", payload: { steps: 3 } });

    expect(queue.add).toHaveBeenCalledWith("demo", { steps: 3 }, { jobId: undefined });
    expect(result).toEqual({ jobId: "42", queue: HEAVY_QUEUE, state: "queued" });
  });

  it("usa la clave idempotente como jobId (mismo id ⇒ no duplica)", async () => {
    queue.add.mockResolvedValue({ id: "pedido-99" } as never);

    const result = await service.enqueue({ name: "demo", idempotencyKey: "pedido-99" });

    expect(queue.add).toHaveBeenCalledWith("demo", {}, { jobId: "pedido-99" });
    expect(result.jobId).toBe("pedido-99");
  });

  it("devuelve null si el job no existe", async () => {
    queue.getJob.mockResolvedValue(undefined as never);

    expect(await service.getJob("nope")).toBeNull();
  });

  it("mapea el estado interno de BullMQ al ciclo público", async () => {
    queue.getJob.mockResolvedValue({
      id: "42",
      name: "demo",
      returnvalue: null,
      getState: jest.fn().mockResolvedValue("waiting"),
    } as never);

    const status = await service.getJob("42");

    expect(status).toEqual({ jobId: "42", name: "demo", state: "queued", result: null });
  });
});
