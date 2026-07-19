import { Job, Queue } from "bullmq";
import { moveToDlqIfExhausted } from "./dlq.handler";

const makeJob = (attemptsMade: number, attempts: number): Job =>
  ({
    id: "42",
    name: "demo",
    data: { steps: 1 },
    attemptsMade,
    opts: { attempts },
  }) as unknown as Job;

describe("moveToDlqIfExhausted", () => {
  let dlqQueue: jest.Mocked<Pick<Queue, "add">>;
  const err = new Error("boom");

  beforeEach(() => {
    dlqQueue = { add: jest.fn().mockResolvedValue({}) };
    delete process.env.OPS_NOTIFY_WEBHOOK_URL;
    delete process.env.OPS_NOTIFY_WEBHOOK_SECRET;
  });

  it("no mueve el job si aún quedan reintentos", async () => {
    const moved = await moveToDlqIfExhausted(dlqQueue as unknown as Queue, makeJob(1, 3), err);

    expect(moved).toBe(false);
    expect(dlqQueue.add).not.toHaveBeenCalled();
  });

  it("mueve el job a la DLQ al agotar los intentos, con contexto del fallo", async () => {
    const moved = await moveToDlqIfExhausted(dlqQueue as unknown as Queue, makeJob(3, 3), err);

    expect(moved).toBe(true);
    expect(dlqQueue.add).toHaveBeenCalledWith(
      "demo",
      expect.objectContaining({
        originalQueue: "heavy",
        jobId: "42",
        payload: { steps: 1 },
        failedReason: "boom",
        attemptsMade: 3,
      }),
      { jobId: "42" }, // idempotente: mover dos veces no duplica
    );
  });

  it("alerta a ops-notify-bot con el contrato del bot (type + secret)", async () => {
    process.env.OPS_NOTIFY_WEBHOOK_URL = "http://ops-notify-bot:3001/webhook";
    process.env.OPS_NOTIFY_WEBHOOK_SECRET = "s3cret";
    const fetchMock = jest.fn().mockResolvedValue({ ok: true });
    global.fetch = fetchMock as unknown as typeof fetch;

    await moveToDlqIfExhausted(dlqQueue as unknown as Queue, makeJob(3, 3), err);

    expect(fetchMock).toHaveBeenCalledWith(
      "http://ops-notify-bot:3001/webhook",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ "x-webhook-secret": "s3cret" }),
      }),
    );
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body).toMatchObject({
      type: "job_dlq",
      service: "taskforge",
      queue: "heavy",
      jobId: "42",
      failedReason: "boom",
      attemptsMade: 3,
    });
  });

  it("una alerta caída no impide mover el job a la DLQ", async () => {
    process.env.OPS_NOTIFY_WEBHOOK_URL = "http://ops-notify-bot/webhook";
    global.fetch = jest.fn().mockRejectedValue(new Error("red caída")) as unknown as typeof fetch;

    const moved = await moveToDlqIfExhausted(dlqQueue as unknown as Queue, makeJob(3, 3), err);

    expect(moved).toBe(true);
    expect(dlqQueue.add).toHaveBeenCalled();
  });
});
