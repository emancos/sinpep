import { Controller, Get, Inject, Optional, ServiceUnavailableException } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sql } from 'drizzle-orm';
import { AppService } from './app.service';
import { DATABASE_CONNECTION } from './database/database.constants';
import { StorageService } from './storage/storage.service';
import * as schema from './database';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    @Optional()
    @Inject(DATABASE_CONNECTION)
    private readonly db?: NodePgDatabase<typeof schema>,
    @Optional()
    private readonly storageService?: StorageService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health')
  async getHealth() {
    let databaseStatus: 'up' | 'down' = 'up';

    if (this.db) {
      try {
        await this.db.execute(sql`SELECT 1`);
      } catch {
        databaseStatus = 'down';
      }
    }

    const payload = {
      status: databaseStatus === 'up' ? 'ok' : 'error',
      database: databaseStatus,
      storage: this.storageService ? this.storageService.getActiveDriver() : 'unknown',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };

    if (databaseStatus !== 'up') {
      throw new ServiceUnavailableException(payload);
    }

    return payload;
  }
}
