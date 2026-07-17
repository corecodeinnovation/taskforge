import { IsInt, IsNotEmpty, IsObject, IsOptional, IsString, Max, Min } from "class-validator";
import { MAX_PRIORITY, MIN_PRIORITY } from "../../queues/queues.config";

// pattern y everyMs son excluyentes (lo valida el service): cron para
// horarios ("0 3 * * *", acepta 6 campos con segundos) o intervalo fijo en ms.
export class UpsertScheduleDto {
  @IsString()
  @IsNotEmpty()
  name!: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  pattern?: string;

  @IsOptional()
  @IsInt()
  @Min(1000)
  everyMs?: number;

  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;

  @IsOptional()
  @IsInt()
  @Min(MIN_PRIORITY)
  @Max(MAX_PRIORITY)
  priority?: number;
}
