import { Module } from '@nestjs/common';
import { SchedulesController } from './schedules.controller';
import { SchedulesService } from './schedules.service';
import { ScheduleConflictService } from './schedule-conflict.service';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [SchedulesController],
  providers: [SchedulesService, ScheduleConflictService],
  exports: [SchedulesService, ScheduleConflictService],
})
export class SchedulesModule {}
