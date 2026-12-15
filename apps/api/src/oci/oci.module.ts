import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { StorageModule } from '../storage/storage.module';
import { OciController } from './oci.controller';
import { OciService } from './oci.service';
import { OciCatalogService } from './oci-catalog.service';
import { OciIndicatorsService } from './oci-indicators.service';
import { OciAttachmentService } from './oci-attachment.service';
import { OciApacPoolService } from './oci-apac-pool.service';

@Module({
  imports: [DatabaseModule, StorageModule],
  controllers: [OciController],
  providers: [
    OciService,
    OciCatalogService,
    OciIndicatorsService,
    OciAttachmentService,
    OciApacPoolService,
  ],
  exports: [
    OciService,
    OciCatalogService,
    OciIndicatorsService,
    OciAttachmentService,
    OciApacPoolService,
  ],
})
export class OciModule {}
