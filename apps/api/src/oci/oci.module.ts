import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { OciController } from './oci.controller';
import { OciService } from './oci.service';

@Module({
  imports: [DatabaseModule],
  controllers: [OciController],
  providers: [OciService],
  exports: [OciService],
})
export class OciModule {}
