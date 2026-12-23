import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import type { Request, Response } from 'express';
import { AuditAction, AuditService } from './audit.service';

const IGNORED_PATH_PREFIXES = ['/health', '/telemetry', '/uploads', '/docs'];

const SENSITIVE_READ_RESOURCES = new Set([
  'patients',
  'medical-records',
  'regulation',
  'oci',
  'bpa',
  'reports',
  'users',
  'audit',
]);

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function extractResourceAndId(cleanPath: string, params?: Record<string, string>): {
  resource: string;
  resourceId: string | null;
} {
  const segments = cleanPath.split('/').filter(Boolean);
  const resource = segments[0] || 'root';
  const paramId =
    params?.id ||
    params?.patientId ||
    params?.episodeId ||
    params?.requestId ||
    params?.userId ||
    null;

  if (paramId) {
    return { resource, resourceId: paramId };
  }

  // Fallback para rotas como /patients/<uuid> quando req.params ainda não foi populado
  const uuidSegment = segments.find((seg) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(seg),
  );
  return { resource, resourceId: uuidSegment || null };
}

function resolveAction(method: string, cleanPath: string): AuditAction {
  if (cleanPath.startsWith('/auth/login')) return 'AUTH_LOGIN';
  if (cleanPath.startsWith('/auth/switch-profile')) return 'AUTH_SWITCH_PROFILE';
  if (cleanPath.startsWith('/auth/logout')) return 'AUTH_LOGOUT';
  if (
    method === 'GET' &&
    (cleanPath.includes('/export') ||
      cleanPath.includes('/pdf') ||
      cleanPath.includes('/bpa') ||
      cleanPath.includes('/reports'))
  ) {
    return 'EXPORT';
  }
  if (method === 'GET') return 'READ_SENSITIVE';
  if (method === 'POST') return 'CREATE';
  if (method === 'DELETE') return 'DELETE';
  return 'UPDATE';
}

function shouldAuditRequest(method: string, cleanPath: string, resource: string): boolean {
  if (IGNORED_PATH_PREFIXES.some((prefix) => cleanPath === prefix || cleanPath.startsWith(`${prefix}/`))) {
    return false;
  }

  if (WRITE_METHODS.has(method)) {
    return true;
  }

  if (method === 'GET' && SENSITIVE_READ_RESOURCES.has(resource)) {
    return true;
  }

  return false;
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly auditService: AuditService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<Request & { user?: any }>();
    const res = http.getResponse<Response>();

    const method = (req.method || 'GET').toUpperCase();
    const rawUrl = req.originalUrl || req.url || '/';
    const cleanPath = rawUrl.split('?')[0] || '/';
    const { resource, resourceId } = extractResourceAndId(
      cleanPath,
      req.params as Record<string, string> | undefined,
    );

    if (!shouldAuditRequest(method, cleanPath, resource)) {
      return next.handle();
    }

    const startedAt = Date.now();
    const action = resolveAction(method, cleanPath);

    const recordEvent = (statusCode: number, errorMessage?: string) => {
      const user = req.user;
      const ipAddress =
        (req.headers?.['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
        req.ip ||
        null;

      const metadata: Record<string, unknown> = {};
      if (req.query && Object.keys(req.query).length > 0) {
        metadata.query = req.query;
      }
      if (errorMessage) {
        metadata.error = errorMessage;
      }

      void this.auditService.record({
        action,
        resource,
        resourceId,
        httpMethod: method,
        path: cleanPath,
        statusCode,
        actorUserId: user?.id || user?.userId || null,
        actorName: user?.name || null,
        actorEmail: user?.email || (action === 'AUTH_LOGIN' ? req.body?.email : null) || null,
        actorProfile: user?.activeProfile?.name || user?.profileName || null,
        healthCenterId: user?.healthCenterId || null,
        ipAddress,
        userAgent: (req.headers?.['user-agent'] as string) || null,
        durationMs: Date.now() - startedAt,
        metadata: Object.keys(metadata).length > 0 ? metadata : null,
      });
    };

    return next.handle().pipe(
      tap({
        next: () => {
          recordEvent(res?.statusCode || 200);
        },
        error: (err: any) => {
          const status = Number(err?.status || err?.getStatus?.() || 500);
          recordEvent(status, err?.message || 'Unhandled error');
        },
      }),
    );
  }
}
