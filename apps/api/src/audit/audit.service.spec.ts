import { Logger } from '@nestjs/common';
import { AuditService, sanitizeAuditMetadata } from './audit.service';

function createChain(resolvedValue: any) {
  const chain: any = {
    from: jest.fn(() => chain),
    where: jest.fn(() => chain),
    orderBy: jest.fn(() => chain),
    groupBy: jest.fn(() => chain),
    limit: jest.fn(() => chain),
    offset: jest.fn(() => chain),
    values: jest.fn(() => Promise.resolve(resolvedValue)),
    then: (resolve: any, reject?: any) => Promise.resolve(resolvedValue).then(resolve, reject),
  };
  return chain;
}

describe('AuditService', () => {
  it('sanitizes sensitive keys and truncates long strings in metadata', () => {
    const result = sanitizeAuditMetadata({
      password: 'secret-value',
      accessToken: 'jwt-123',
      cpf: '12345678901',
      status: 'AUTORIZADA',
      longText: 'a'.repeat(250),
      items: [1, 2, 3],
      nested: { senhaAtual: 'abc', page: 2 },
    });

    expect(result).toEqual({
      password: '[REDACTED]',
      accessToken: '[REDACTED]',
      cpf: '[REDACTED]',
      status: 'AUTORIZADA',
      longText: `${'a'.repeat(197)}...`,
      items: '[Array(3)]',
      nested: { senhaAtual: '[REDACTED]', page: 2 },
    });
  });

  it('records sanitized audit log entries safely', async () => {
    const insertChain = createChain(undefined);
    const db: any = {
      insert: jest.fn(() => insertChain),
    };
    const service = new AuditService(db);

    await service.record({
      action: 'READ_SENSITIVE',
      resource: 'patients',
      resourceId: '550e8400-e29b-41d4-a716-446655440000',
      httpMethod: 'get',
      path: '/patients/550e8400-e29b-41d4-a716-446655440000',
      statusCode: 200,
      actorUserId: '550e8400-e29b-41d4-a716-446655440001',
      actorName: 'Dra. Carla',
      actorEmail: 'carla@sinpep.gov.br',
      actorProfile: 'Médico',
      ipAddress: '10.0.0.5',
      durationMs: 42.6,
      metadata: { token: 'secret', filter: 'active' },
    });

    expect(db.insert).toHaveBeenCalledTimes(1);
    const inserted = insertChain.values.mock.calls[0][0];
    expect(inserted).toMatchObject({
      action: 'READ_SENSITIVE',
      resource: 'patients',
      httpMethod: 'GET',
      statusCode: 200,
      actorUserId: '550e8400-e29b-41d4-a716-446655440001',
      durationMs: 43,
      metadata: { token: '[REDACTED]', filter: 'active' },
    });
  });

  it('swallows DB write errors and logs a warning instead of failing the request', async () => {
    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const db: any = {
      insert: jest.fn(() => ({
        values: jest.fn().mockRejectedValue(new Error('DB offline')),
      })),
    };
    const service = new AuditService(db);

    await expect(
      service.record({
        action: 'CREATE',
        resource: 'medical-records',
        httpMethod: 'POST',
        path: '/medical-records',
        statusCode: 201,
      }),
    ).resolves.toBeUndefined();

    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('DB offline'));
    warnSpy.mockRestore();
  });

  it('lists paginated audit logs with filters', async () => {
    const rows = [{ id: 'log-1', action: 'READ_SENSITIVE', resource: 'patients' }];
    const db: any = {
      select: jest
        .fn()
        .mockReturnValueOnce(createChain(rows))
        .mockReturnValueOnce(createChain([{ count: 12 }])),
    };
    const service = new AuditService(db);

    const result = await service.findLogs({
      page: 2,
      limit: 10,
      resource: 'patients',
      action: 'READ_SENSITIVE',
      actorUserId: '550e8400-e29b-41d4-a716-446655440001',
      resourceId: 'pat-1',
      dateFrom: '2026-01-01',
      dateTo: '2026-12-31',
      search: 'carla',
    });

    expect(result).toEqual({
      data: rows,
      meta: {
        total: 12,
        page: 2,
        limit: 10,
        totalPages: 2,
      },
    });
  });

  it('returns aggregated audit summary', async () => {
    const db: any = {
      select: jest
        .fn()
        .mockReturnValueOnce(createChain([{ total: 100, last24h: 18 }]))
        .mockReturnValueOnce(createChain([{ resource: 'patients', count: 40 }]))
        .mockReturnValueOnce(createChain([{ action: 'READ_SENSITIVE', count: 60 }])),
    };
    const service = new AuditService(db);

    const summary = await service.getSummary();

    expect(summary).toEqual({
      total: 100,
      last24h: 18,
      byResource: [{ resource: 'patients', count: 40 }],
      byAction: [{ action: 'READ_SENSITIVE', count: 60 }],
    });
  });
});
