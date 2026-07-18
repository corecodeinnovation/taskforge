import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Put,
} from "@nestjs/common";
import { Scopes } from "../auth/scopes.decorator";
import { UpsertScheduleDto } from "./dto/upsert-schedule.dto";
import { ScheduleInfo, SchedulesService } from "./schedules.service";

@Controller("schedules")
export class SchedulesController {
  constructor(private readonly schedules: SchedulesService) {}

  // PUT idempotente: mismo id ⇒ actualiza el schedule, nunca lo duplica.
  @Put(":id")
  @Scopes("taskforge:schedules")
  upsert(@Param("id") id: string, @Body() dto: UpsertScheduleDto): Promise<ScheduleInfo> {
    return this.schedules.upsert(id, dto);
  }

  @Get()
  @Scopes("taskforge:read")
  list(): Promise<ScheduleInfo[]> {
    return this.schedules.list();
  }

  @Delete(":id")
  @HttpCode(204)
  @Scopes("taskforge:schedules")
  async remove(@Param("id") id: string): Promise<void> {
    const removed = await this.schedules.remove(id);
    if (!removed) throw new NotFoundException(`schedule ${id} no existe`);
  }
}
