import { lastValueFrom, of, throwError } from 'rxjs';
import { AuditInterceptor } from './audit.interceptor';
import { AuditService } from './audit.service';

function createMockContext(req: any, res: any = { statusCode: 200 }, type = 'http') {
  return {
    getType: () => type,
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res,
    }),
  } as any;
}

describe('AuditInterceptor', () => {
  let auditService: { record: jest.Mock };
  let interceptor: AuditInterceptor;

  beforeEach(() => {
    auditService = { record: jest.fn().mockResolvedValue(undefined) };
    interceptor = new AuditInterceptor(auditService as unknown as AuditService);
  });

  it('records sensitive GET access to clinical resources', async () => {
    const ctx = createMockContext({
      method: 'GET',
      originalUrl: '/patients/550e8400-e29b-41d4-a716-446655440000?include=history',
      params: { id: '550e8400-e29b-41d4-a716-446655440000' },
      query: { include: 'history' },
      headers: { 'x-forwarded-for': '203.0.113.5, 10.0.0.1', 'user-agent': 'Vitest' },
      user: {
        id: '550e8400-e29b-41d4-a716-446655440001',
        name: 'Dr. João',
        email: 'joao@sinpep.gov.br',
        activeProfile: { name: 'Médico' },
        healthCenterId: '550e8400-e29b-41d4-a716-446655440002',
      },
    });

    await lastValueFrom(interceptor.intercept(ctx, { handle: () => of({ ok: true }) }));

    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'READ_SENSITIVE',
        resource: 'patients',
        resourceId: '550e8400-e29b-41d4-a716-446655440000',
        httpMethod: 'GET',
        statusCode: 200,
        actorUserId: '550e8400-e29b-41d4-a716-446655440001',
        actorProfile: 'Médico',
        ipAddress: '203.0.113.5',
      }),
    );
  });

  it('records write operations and auth login events including error status', async () => {
    const ctx = createMockContext({
      method: 'POST',
      originalUrl: '/auth/login',
      body: { email: 'user@sinpep.gov.br' },
      headers: {},
      ip: '127.0.0.1',
    });

    await expect(
      lastValueFrom(
        interceptor.intercept(ctx, {
          handle: () => throwError(() => ({ status: 401, message: 'Credenciais inválidas' })),
        }),
      ),
    ).rejects.toBeDefined();

    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'AUTH_LOGIN',
        resource: 'auth',
        statusCode: 401,
        actorEmail: 'user@sinpep.gov.br',
        metadata: { error: 'Credenciais inválidas' },
      }),
    );
  });

  it('skips ignored routes (/health, /telemetry) and non-sensitive GETs (/specialties)', async () => {
    const healthCtx = createMockContext({ method: 'GET', originalUrl: '/health', headers: {} });
    const telemetryCtx = createMockContext({
      method: 'POST',
      originalUrl: '/telemetry/frontend-errors',
      headers: {},
    });
    const specialtiesCtx = createMockContext({
      method: 'GET',
      originalUrl: '/specialties',
      headers: {},
    });

    await lastValueFrom(interceptor.intercept(healthCtx, { handle: () => of({ status: 'ok' }) }));
    await lastValueFrom(interceptor.intercept(telemetryCtx, { handle: () => of({ accepted: true }) }));
    await lastValueFrom(interceptor.intercept(specialtiesCtx, { handle: () => of([]) }));

    expect(auditService.record).not.toHaveBeenCalled();
  });

  it('marks report/BPA GET endpoints as EXPORT', async () => {
    const ctx = createMockContext({
      method: 'GET',
      originalUrl: '/bpa/export?competency=2026-12',
      query: { competency: '2026-12' },
      headers: {},
      user: { id: 'u-1', name: 'Admin' },
    });

    await lastValueFrom(interceptor.intercept(ctx, { handle: () => of('file') }));

    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'EXPORT',
        resource: 'bpa',
      }),
    );
  });
});
