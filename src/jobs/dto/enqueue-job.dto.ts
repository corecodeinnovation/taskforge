import { IsNotEmpty, IsObject, IsOptional, IsString } from "class-validator";

export class EnqueueJobDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;

  // Misma clave ⇒ mismo jobId en BullMQ ⇒ el job no se encola dos veces.
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  idempotencyKey?: string;
}
