export interface RetryConfig {
  attempts: number;
  baseMs: number;
  maxMs: number;
}

export function retryConfigFromEnv(): RetryConfig {
  return {
    attempts: intFromEnv("JOB_ATTEMPTS", 3),
    baseMs: intFromEnv("BACKOFF_BASE_MS", 1000),
    maxMs: intFromEnv("BACKOFF_MAX_MS", 30000),
  };
}

function intFromEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}
