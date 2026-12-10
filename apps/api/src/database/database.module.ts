import { Global, Logger, Module } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import pkg from 'pg';
const { Pool } = pkg;
import * as dbSchema from './index';
import * as dotenv from 'dotenv';
import { DatabaseMigrationService } from './database-migration.service';
dotenv.config();

import { DATABASE_CONNECTION } from './database.constants';
export { DATABASE_CONNECTION } from './database.constants';

@Global()
@Module({
  providers: [
    {
      provide: DATABASE_CONNECTION,
      useFactory: async () => {
        const logger = new Logger('DatabasePool');
        const useSsl = process.env.DATABASE_SSL === 'true';

        const pool = new Pool({
          connectionString: process.env.DATABASE_URL,
          max: Number(process.env.DB_POOL_MAX) || 20,
          idleTimeoutMillis: Number(process.env.DB_POOL_IDLE_TIMEOUT_MS) || 30_000,
          connectionTimeoutMillis: Number(process.env.DB_POOL_CONNECT_TIMEOUT_MS) || 5_000,
          ...(useSsl ? { ssl: { rejectUnauthorized: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED !== 'false' } } : {}),
        });

        pool.on('error', (err) => {
          logger.error(`Unexpected PostgreSQL idle client error: ${err.message}`);
        });

        return drizzle(pool, { schema: dbSchema });
      },
    },
    DatabaseMigrationService,
  ],
  exports: [DATABASE_CONNECTION, DatabaseMigrationService],
})
export class DatabaseModule {}
