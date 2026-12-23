import { Module } from '@nestjs/common';
import { SchedulesController } from './schedules.controller';
import { SchedulesService } from './schedules.service';
import { ScheduleConflictService } from './schedule-conflict.service';
import { ScheduleDependenciesService } from './schedule-dependencies.service';
import { ScheduleBookingService } from './schedule-booking.service';
import { DatabaseModule } from '../database/database.module';

@Module({
  imports: [DatabaseModule],
  controllers: [SchedulesController],
  providers: [
    SchedulesService,
    ScheduleConflictService,
    ScheduleDependenciesService,
    ScheduleBookingService,
  ],
  exports: [
    SchedulesService,
    ScheduleConflictService,
    ScheduleDependenciesService,
    ScheduleBookingService,
  ],
})
export class SchedulesModule {}
