import { exponentialBackoffWithJitter } from "./backoff";

const config = { attempts: 5, baseMs: 1000, maxMs: 30000 };

describe("exponentialBackoffWithJitter", () => {
  it("crece exponencialmente con los intentos (sin jitter: random=1)", () => {
    const noJitter = () => 0.999999;
    const delays = [1, 2, 3, 4].map((n) => exponentialBackoffWithJitter(n, config, noJitter));

    expect(delays[0]).toBeLessThan(1000);
    expect(delays[1]).toBeLessThan(2000);
    expect(delays[2]).toBeLessThan(4000);
    expect(delays[3]).toBeLessThan(8000);
    expect(delays[0] < delays[1] && delays[1] < delays[2] && delays[2] < delays[3]).toBe(true);
  });

  it("respeta el techo maxMs", () => {
    const noJitter = () => 0.999999;
    // 2^19 * 1000 supera por mucho el máximo: debe quedar acotado.
    expect(exponentialBackoffWithJitter(20, config, noJitter)).toBeLessThan(30000);
  });

  it("aplica full jitter: el delay cae en [0, ventana exponencial)", () => {
    for (let i = 0; i < 200; i++) {
      const delay = exponentialBackoffWithJitter(3, config);
      expect(delay).toBeGreaterThanOrEqual(0);
      expect(delay).toBeLessThan(4000);
    }
  });

  it("con random=0 el delay es 0 (límite inferior del jitter)", () => {
    expect(exponentialBackoffWithJitter(3, config, () => 0)).toBe(0);
  });
});
