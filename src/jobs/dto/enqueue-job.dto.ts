import { IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Max, Min } from "class-validator";
import { MAX_PRIORITY, MIN_PRIORITY } from "../../queues/queues.config";

export class EnqueueJobDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;

  // 1 = más urgente (semántica BullMQ). Sin priority ⇒ default de la cola.
  @IsOptional()
  @IsInt()
  @Min(MIN_PRIORITY)
  @Max(MAX_PRIORITY)
  priority?: number;

  // Delayed job: el worker no lo toma hasta que venza el delay.
  @IsOptional()
  @IsInt()
  @Min(1)
  delayMs?: number;

  // Misma clave ⇒ mismo jobId en BullMQ ⇒ el job no se encola dos veces.
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  idempotencyKey?: string;
}
