import { RetryConfig } from "./retry.config";

// Backoff exponencial con full jitter (AWS): delay = random(0, min(base * 2^(n-1), max)).
// El jitter desincroniza los reintentos y evita que una caída masiva golpee
// al recurso en oleadas ("thundering herd").
export function exponentialBackoffWithJitter(
  attemptsMade: number,
  { baseMs, maxMs }: RetryConfig,
  random: () => number = Math.random,
): number {
  const exponential = Math.min(baseMs * 2 ** (Math.max(attemptsMade, 1) - 1), maxMs);
  return Math.floor(random() * exponential);
}
