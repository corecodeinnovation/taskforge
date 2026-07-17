import { Job } from "bullmq";
import { processHeavyJob } from "./heavy.processor";

const jobWith = (data: Record<string, unknown>, attemptsMade = 0): Job =>
  ({ data, attemptsMade }) as Job;

describe("processHeavyJob", () => {
  it("procesa la cantidad de pasos del payload", async () => {
    const result = await processHeavyJob(jobWith({ steps: 2 }));

    expect(result.processed).toBe(true);
    expect(result.steps).toBe(2);
    expect(result.durationMs).toBeGreaterThanOrEqual(400);
  });

  it("aplica el default ante un payload sin steps o inválido", async () => {
    expect((await processHeavyJob(jobWith({ steps: -1 }))).steps).toBe(5);
  }, 10000);

  it("acota los pasos al máximo permitido", async () => {
    expect((await processHeavyJob(jobWith({ steps: 500 }))).steps).toBe(20);
  }, 10000);

  it("falla siempre con payload.fail (demo de reintentos hasta DLQ)", async () => {
    await expect(processHeavyJob(jobWith({ fail: true }))).rejects.toThrow("fallo simulado");
  });

  it("con failUntilAttempt falla en los intentos previos y se recupera en el intento N", async () => {
    await expect(processHeavyJob(jobWith({ failUntilAttempt: 2 }, 0))).rejects.toThrow(
      "transitorio",
    );

    const result = await processHeavyJob(jobWith({ steps: 1, failUntilAttempt: 2 }, 1));
    expect(result.processed).toBe(true);
  });
});
