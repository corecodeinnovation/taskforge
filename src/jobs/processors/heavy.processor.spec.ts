import { Job } from "bullmq";
import { processHeavyJob } from "./heavy.processor";

const jobWith = (data: Record<string, unknown>): Job => ({ data }) as Job;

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
});
