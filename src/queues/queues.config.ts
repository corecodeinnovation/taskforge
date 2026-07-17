import { HEAVY_QUEUE } from "./queues.constants";

// Prioridad por cola: cada cola declara la prioridad default de sus jobs
// (semántica BullMQ: 1 = más urgente). Un job puede traer la suya y pisarla.
// Toda cola nueva por tipo de carga se registra aquí con su default.
export interface QueueConfig {
  defaultPriority: number;
}

export const QUEUE_CONFIGS: Record<string, QueueConfig> = {
  [HEAVY_QUEUE]: { defaultPriority: 5 },
};

// Rango expuesto por la API para la prioridad por job.
export const MIN_PRIORITY = 1;
export const MAX_PRIORITY = 10;
