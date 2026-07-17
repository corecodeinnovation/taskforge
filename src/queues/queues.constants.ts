// Nombres de colas y tokens de inyección. Cada cola nueva se registra aquí.
export const HEAVY_QUEUE = "heavy";
export const HEAVY_QUEUE_TOKEN = "HEAVY_QUEUE";

// Dead Letter Queue: destino de los jobs que agotaron sus reintentos.
export const DLQ_QUEUE = "dlq";
export const DLQ_QUEUE_TOKEN = "DLQ_QUEUE";
