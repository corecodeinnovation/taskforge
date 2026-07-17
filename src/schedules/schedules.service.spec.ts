import { BadRequestException } from "@nestjs/common";
import { Queue } from "bullmq";
import { SchedulesService } from "./schedules.service";

type QueueMock = jest.Mocked<
  Pick<Queue, "upsertJobScheduler" | "getJobSchedulers" | "removeJobScheduler">
>;

describe("SchedulesService", () => {
  let queue: QueueMock;
  let service: SchedulesService;

  beforeEach(() => {
    queue = {
      upsertJobScheduler: jest.fn().mockResolvedValue({}),
      getJobSchedulers: jest.fn().mockResolvedValue([]),
      removeJobScheduler: jest.fn(),
    };
    service = new SchedulesService(queue as unknown as Queue);
  });

  it("crea un schedule cron con upsert idempotente por id", async () => {
    queue.getJobSchedulers.mockResolvedValue([
      { key: "reporte", name: "reporte-diario", pattern: "0 3 * * *", next: 1700000000000 },
    ] as never);

    const result = await service.upsert("reporte", {
      name: "reporte-diario",
      pattern: "0 3 * * *",
    });

    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      "reporte",
      { pattern: "0 3 * * *" },
      { name: "reporte-diario", data: {}, opts: {} },
    );
    expect(result).toMatchObject({ id: "reporte", pattern: "0 3 * * *", everyMs: null });
  });

  it("crea un schedule por intervalo con everyMs", async () => {
    queue.getJobSchedulers.mockResolvedValue([
      { key: "ping", name: "ping", every: "5000", next: 1700000000000 },
    ] as never);

    const result = await service.upsert("ping", { name: "ping", everyMs: 5000 });

    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      "ping",
      { every: 5000 },
      { name: "ping", data: {}, opts: {} },
    );
    expect(result).toMatchObject({ id: "ping", pattern: null, everyMs: 5000 });
  });

  it("rechaza declarar pattern y everyMs a la vez (o ninguno)", async () => {
    await expect(
      service.upsert("x", { name: "x", pattern: "* * * * *", everyMs: 5000 }),
    ).rejects.toThrow(BadRequestException);
    await expect(service.upsert("x", { name: "x" })).rejects.toThrow(BadRequestException);
    expect(queue.upsertJobScheduler).not.toHaveBeenCalled();
  });

  it("mapea un pattern cron inválido a 400", async () => {
    queue.upsertJobScheduler.mockRejectedValue(new Error("Invalid cron expression"));

    await expect(service.upsert("x", { name: "x", pattern: "no-es-cron" })).rejects.toThrow(
      BadRequestException,
    );
  });

  it("pasa la prioridad del schedule a los jobs que produce", async () => {
    queue.getJobSchedulers.mockResolvedValue([{ key: "vip", name: "vip" }] as never);

    await service.upsert("vip", { name: "vip", everyMs: 5000, priority: 1 });

    expect(queue.upsertJobScheduler).toHaveBeenCalledWith(
      "vip",
      { every: 5000 },
      { name: "vip", data: {}, opts: { priority: 1 } },
    );
  });

  it("remove devuelve false si el schedule no existía", async () => {
    queue.removeJobScheduler.mockResolvedValue(false as never);

    expect(await service.remove("nope")).toBe(false);
  });
});
