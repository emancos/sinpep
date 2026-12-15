import { Module } from '@nestjs/common';
import { RegulationService } from './regulation.service';
import { RegulationController } from './regulation.controller';
import { AutoSchedulingService } from './auto-scheduling.service';
import { AutoSchedulingController } from './auto-scheduling.controller';
import { EsusImportService } from './esus-import.service';
import { EsusDoctorImporterService } from './esus-doctor-importer.service';
import { RegulationScopeService } from './regulation-scope.service';
import { EsusImportController } from './esus-import.controller';
import { DatabaseModule } from '../database/database.module';
import { StorageModule } from '../storage/storage.module';
import { EventsModule } from '../events/events.module';
import { IntegraSusModule } from '../integra-sus/integra-sus.module';
import { RateLimitGuard } from '../common/guards/rate-limit.guard';

@Module({
  imports: [DatabaseModule, StorageModule, EventsModule, IntegraSusModule],
  controllers: [RegulationController, AutoSchedulingController, EsusImportController],
  providers: [
    RegulationService,
    RegulationScopeService,
    AutoSchedulingService,
    EsusImportService,
    EsusDoctorImporterService,
    RateLimitGuard,
  ],
  exports: [
    RegulationService,
    RegulationScopeService,
    AutoSchedulingService,
    EsusImportService,
    EsusDoctorImporterService,
  ],
})
export class RegulationModule {}
