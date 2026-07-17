import { Job } from "bullmq";
import {
  recordEnqueued,
  recordJobActive,
  recordJobCompleted,
  recordJobDlq,
  recordJobFailed,
} from "./job-records";

const makeJob = (attemptsMade = 0, attempts = 3): Job =>
  ({
    id: "42",
    name: "demo",
    data: { steps: 1 },
    attemptsMade,
    opts: { attempts, priority: 5 },
  }) as unknown as Job;

describe("job-records", () => {
  let db: { jobRecord: { upsert: jest.Mock } };

  beforeEach(() => {
    db = { jobRecord: { upsert: jest.fn().mockResolvedValue({}) } };
  });

  const upsertArg = () => db.jobRecord.upsert.mock.calls[0][0];

  it("recordEnqueued hace upsert por jobId (reenvíos idempotentes)", async () => {
    await recordEnqueued(db as never, {
      jobId: "pedido-99",
      name: "demo",
      state: "queued",
      priority: 5,
      payload: { steps: 1 },
    });

    expect(upsertArg().where).toEqual({ id: "pedido-99" });
    expect(upsertArg().create).toMatchObject({ queue: "heavy", state: "queued" });
    expect(upsertArg().update).toMatchObject({ state: "queued" });
  });

  it("recordJobActive marca active con los intentos", async () => {
    await recordJobActive(db as never, makeJob(1));

    expect(upsertArg().update).toMatchObject({ state: "active", attemptsMade: 1 });
  });

  it("recordJobCompleted guarda resultado y finishedAt", async () => {
    await recordJobCompleted(db as never, makeJob(1), { processed: true });

    const update = upsertArg().update;
    expect(update).toMatchObject({ state: "completed", result: { processed: true } });
    expect(update.finishedAt).toBeInstanceOf(Date);
  });

  it("un fallo intermedio queda como delayed (reintento pendiente)", async () => {
    await recordJobFailed(db as never, makeJob(1, 3), new Error("boom"));

    expect(upsertArg().update).toMatchObject({
      state: "delayed",
      failedReason: "boom",
      finishedAt: null,
    });
  });

  it("el fallo final queda como failed con finishedAt", async () => {
    await recordJobFailed(db as never, makeJob(3, 3), new Error("boom"));

    const update = upsertArg().update;
    expect(update).toMatchObject({ state: "failed", failedReason: "boom" });
    expect(update.finishedAt).toBeInstanceOf(Date);
  });

  it("recordJobDlq marca dlq y el create cubre jobs que no pasaron por la API", async () => {
    await recordJobDlq(db as never, makeJob(3, 3));

    expect(upsertArg().update).toEqual({ state: "dlq" });
    // ticks de cron: si no existe la fila, el create la arma desde el job
    expect(upsertArg().create).toMatchObject({ id: "42", queue: "heavy", name: "demo" });
  });
});
