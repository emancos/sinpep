import { Inject, Injectable, Logger } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { and, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import * as crypto from 'crypto';
import * as schema from '../database/schema';
import { DATABASE_CONNECTION } from '../database/database.constants';

export type AuditAction =
  | 'CREATE'
  | 'READ_SENSITIVE'
  | 'UPDATE'
  | 'DELETE'
  | 'EXPORT'
  | 'AUTH_LOGIN'
  | 'AUTH_SWITCH_PROFILE'
  | 'AUTH_LOGOUT';

export interface AuditLogInput {
  action: AuditAction;
  resource: string;
  resourceId?: string | null;
  httpMethod: string;
  path: string;
  statusCode: number;
  actorUserId?: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  actorProfile?: string | null;
  healthCenterId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  durationMs?: number | null;
  metadata?: Record<string, unknown> | null;
}

export interface FindAuditLogsFilters {
  page?: number;
  limit?: number;
  resource?: string;
  action?: string;
  actorUserId?: string;
  resourceId?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

const SENSITIVE_KEY_PATTERN =
  /pass|senha|token|secret|authorization|cookie|cpf|cns|password|credential|private/i;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isValidUuid(value?: string | null): value is string {
  return Boolean(value && UUID_PATTERN.test(value));
}

export function sanitizeAuditMetadata(
  input: Record<string, unknown> | null | undefined,
  depth = 0,
): Record<string, unknown> | null {
  if (!input || typeof input !== 'object' || Array.isArray(input) || depth > 2) {
    return null;
  }

  const sanitized: Record<string, unknown> = {};
  const entries = Object.entries(input).slice(0, 25);

  for (const [key, value] of entries) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      sanitized[key] = '[REDACTED]';
      continue;
    }

    if (value === null || value === undefined) {
      continue;
    }

    if (typeof value === 'string') {
      sanitized[key] = value.length > 200 ? `${value.slice(0, 197)}...` : value;
    } else if (typeof value === 'number' || typeof value === 'boolean') {
      sanitized[key] = value;
    } else if (Array.isArray(value)) {
      sanitized[key] = `[Array(${value.length})]`;
    } else if (typeof value === 'object') {
      sanitized[key] = sanitizeAuditMetadata(value as Record<string, unknown>, depth + 1);
    }
  }

  return Object.keys(sanitized).length > 0 ? sanitized : null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async record(entry: AuditLogInput): Promise<void> {
    try {
      await this.db.insert(schema.auditLogs).values({
        id: crypto.randomUUID(),
        action: entry.action,
        resource: entry.resource.slice(0, 80),
        resourceId: entry.resourceId ? String(entry.resourceId).slice(0, 120) : null,
        httpMethod: entry.httpMethod.toUpperCase().slice(0, 10),
        path: entry.path.slice(0, 500),
        statusCode: entry.statusCode,
        actorUserId: isValidUuid(entry.actorUserId) ? entry.actorUserId : null,
        actorName: entry.actorName ? entry.actorName.slice(0, 160) : null,
        actorEmail: entry.actorEmail ? entry.actorEmail.slice(0, 160) : null,
        actorProfile: entry.actorProfile ? entry.actorProfile.slice(0, 120) : null,
        healthCenterId: isValidUuid(entry.healthCenterId) ? entry.healthCenterId : null,
        ipAddress: entry.ipAddress ? entry.ipAddress.slice(0, 80) : null,
        userAgent: entry.userAgent ? entry.userAgent.slice(0, 300) : null,
        durationMs: typeof entry.durationMs === 'number' ? Math.max(0, Math.round(entry.durationMs)) : null,
        metadata: sanitizeAuditMetadata(entry.metadata),
        createdAt: new Date().toISOString(),
      });
    } catch (error) {
      // Trilha de auditoria nunca deve derrubar operações clínicas ou administrativas
      this.logger.warn(
        `Falha ao gravar registro de auditoria (${entry.action} ${entry.resource}): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  async findLogs(filters: FindAuditLogsFilters = {}) {
    const page = Math.max(1, Number(filters.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(filters.limit) || 25));
    const offset = (page - 1) * limit;

    const conditions = [];

    if (filters.resource?.trim()) {
      conditions.push(eq(schema.auditLogs.resource, filters.resource.trim()));
    }
    if (filters.action?.trim()) {
      conditions.push(eq(schema.auditLogs.action, filters.action.trim()));
    }
    if (isValidUuid(filters.actorUserId)) {
      conditions.push(eq(schema.auditLogs.actorUserId, filters.actorUserId));
    }
    if (filters.resourceId?.trim()) {
      conditions.push(eq(schema.auditLogs.resourceId, filters.resourceId.trim()));
    }
    if (filters.dateFrom?.trim()) {
      conditions.push(gte(schema.auditLogs.createdAt, filters.dateFrom.trim()));
    }
    if (filters.dateTo?.trim()) {
      const dateTo = filters.dateTo.trim().length === 10
        ? `${filters.dateTo.trim()}T23:59:59.999Z`
        : filters.dateTo.trim();
      conditions.push(lte(schema.auditLogs.createdAt, dateTo));
    }
    if (filters.search?.trim()) {
      const pattern = `%${filters.search.trim()}%`;
      conditions.push(
        or(
          ilike(schema.auditLogs.actorName, pattern),
          ilike(schema.auditLogs.actorEmail, pattern),
          ilike(schema.auditLogs.path, pattern),
          ilike(schema.auditLogs.resourceId, pattern),
        ),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [rows, countRows] = await Promise.all([
      this.db
        .select()
        .from(schema.auditLogs)
        .where(whereClause)
        .orderBy(desc(schema.auditLogs.createdAt))
        .limit(limit)
        .offset(offset),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(schema.auditLogs)
        .where(whereClause),
    ]);

    const total = Number(countRows[0]?.count ?? 0);

    return {
      data: rows,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getSummary() {
    const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const [totals, byResource, byAction] = await Promise.all([
      this.db
        .select({
          total: sql<number>`count(*)::int`,
          last24h: sql<number>`count(*) filter (where ${schema.auditLogs.createdAt} >= ${since24h})::int`,
        })
        .from(schema.auditLogs),
      this.db
        .select({
          resource: schema.auditLogs.resource,
          count: sql<number>`count(*)::int`,
        })
        .from(schema.auditLogs)
        .groupBy(schema.auditLogs.resource)
        .orderBy(desc(sql`count(*)`))
        .limit(15),
      this.db
        .select({
          action: schema.auditLogs.action,
          count: sql<number>`count(*)::int`,
        })
        .from(schema.auditLogs)
        .groupBy(schema.auditLogs.action)
        .orderBy(desc(sql`count(*)`)),
    ]);

    return {
      total: Number(totals[0]?.total ?? 0),
      last24h: Number(totals[0]?.last24h ?? 0),
      byResource,
      byAction,
    };
  }
}
