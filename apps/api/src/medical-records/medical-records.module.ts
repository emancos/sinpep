import { Module } from '@nestjs/common';
import { MedicalRecordsService } from './medical-records.service';
import { MedicalRecordsController } from './medical-records.controller';
import { MedicalRecordsGlobalController } from './medical-records-global.controller';
import { DatabaseModule } from '../database/database.module';
import { StorageModule } from '../storage/storage.module';
import { EventsModule } from '../events/events.module';
import { OciModule } from '../oci/oci.module';

@Module({
  imports: [DatabaseModule, StorageModule, EventsModule, OciModule],
  controllers: [MedicalRecordsController, MedicalRecordsGlobalController],
  providers: [MedicalRecordsService],
})
export class MedicalRecordsModule {}
