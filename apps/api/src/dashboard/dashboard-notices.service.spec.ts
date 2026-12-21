import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { DashboardNoticesService } from './dashboard-notices.service';

describe('DashboardNoticesService', () => {
  const makeSelectChain = (result: any[]) => {
    const orderBy = jest.fn().mockResolvedValue(result);
    const where = jest.fn(() => {
      const p: any = Promise.resolve(result);
      p.orderBy = orderBy;
      return p;
    });
    const leftJoin = jest.fn(() => ({ where }));
    const innerJoin = jest.fn(() => ({ leftJoin }));
    const from = jest.fn(() => ({ innerJoin }));
    return { from, innerJoin, leftJoin, where, orderBy };
  };

  const createMockDb = () => {
    const values = jest.fn().mockResolvedValue(undefined);
    const whereUpdate = jest.fn().mockResolvedValue(undefined);
    const set = jest.fn(() => ({ where: whereUpdate }));
    const whereDelete = jest.fn().mockResolvedValue(undefined);
    return {
      select: jest.fn(),
      insert: jest.fn(() => ({ values })),
      update: jest.fn(() => ({ set })),
      delete: jest.fn(() => ({ where: whereDelete })),
    } as any;
  };

  it('getNotices returns active notices with and without healthCenterId', async () => {
    const db = createMockDb();
    db.select.mockReturnValueOnce(makeSelectChain([{ id: 'n1', title: 'Aviso 1' }]));
    db.select.mockReturnValueOnce(makeSelectChain([{ id: 'n2', title: 'Global' }]));

    const service = new DashboardNoticesService(db);
    expect(await service.getNotices({ id: 'u1', healthCenterId: 'hc1' } as any)).toHaveLength(1);
    expect(await service.getNotices({ id: 'u2', healthCenterId: null } as any)).toHaveLength(1);
  });

  it('createNotice enforces roles and coordinator healthCenterId', async () => {
    const db = createMockDb();
    const service = new DashboardNoticesService(db);

    await expect(
      service.createNotice({ id: 'u1', activeProfileName: 'Recepcionista', permissions: [] } as any, {
        title: 'A',
        content: 'B',
      } as any),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.createNotice(
        { id: 'u2', activeProfileName: 'Coordenador de Unidade', permissions: [], healthCenterId: null } as any,
        { title: 'A', content: 'B' } as any,
      ),
    ).rejects.toThrow(ForbiddenException);

    db.select.mockReturnValueOnce(makeSelectChain([{ id: 'n1', title: 'Local', scope: 'HEALTH_CENTER' }]));
    const created = await service.createNotice(
      { id: 'u2', activeProfileName: 'Coordenador de Unidade', permissions: [], healthCenterId: 'hc1' } as any,
      { title: 'Local', content: 'Texto', scope: 'GLOBAL' } as any,
    );
    expect(created.scope).toBe('HEALTH_CENTER');
    expect(db.insert).toHaveBeenCalled();
  });

  it('updateNotice checks author/admin permission and scope restrictions', async () => {
    const db = createMockDb();
    const service = new DashboardNoticesService(db);

    // Not found
    db.select.mockReturnValueOnce(makeSelectChain([]));
    await expect(service.updateNotice({ id: 'u1', permissions: ['admin:access'] } as any, 'x', {})).rejects.toThrow(
      NotFoundException,
    );

    // Not author and not admin
    db.select.mockReturnValueOnce(makeSelectChain([{ id: 'n1', authorId: 'other', scope: 'HEALTH_CENTER', healthCenterId: 'hc1' }]));
    await expect(service.updateNotice({ id: 'u1', permissions: [] } as any, 'n1', { title: 'X' })).rejects.toThrow(
      ForbiddenException,
    );

    // Non-admin trying to promote to GLOBAL
    db.select.mockReturnValueOnce(makeSelectChain([{ id: 'n1', authorId: 'u1', scope: 'HEALTH_CENTER', healthCenterId: 'hc1' }]));
    await expect(
      service.updateNotice({ id: 'u1', permissions: [], healthCenterId: 'hc1' } as any, 'n1', { scope: 'GLOBAL' as any }),
    ).rejects.toThrow(ForbiddenException);

    // Non-admin trying to change healthCenterId
    db.select.mockReturnValueOnce(makeSelectChain([{ id: 'n1', authorId: 'u1', scope: 'HEALTH_CENTER', healthCenterId: 'hc1' }]));
    await expect(
      service.updateNotice({ id: 'u1', permissions: [], healthCenterId: 'hc1' } as any, 'n1', { healthCenterId: 'hc2' }),
    ).rejects.toThrow(ForbiddenException);

    // Admin update succeeds
    db.select
      .mockReturnValueOnce(makeSelectChain([{ id: 'n1', authorId: 'other', scope: 'GLOBAL', healthCenterId: null }]))
      .mockReturnValueOnce(makeSelectChain([{ id: 'n1', title: 'Updated' }]));
    const updated = await service.updateNotice(
      { id: 'admin1', permissions: ['admin:access'] } as any,
      'n1',
      { title: 'Updated', content: 'New', type: 'URGENT' as any, isPinned: true, isActive: true, expiresAt: null },
    );
    expect(updated.title).toBe('Updated');
  });

  it('deleteNotice allows admin/author and blocks others', async () => {
    const db = createMockDb();
    const service = new DashboardNoticesService(db);

    db.select.mockReturnValueOnce(makeSelectChain([{ id: 'n1', authorId: 'other' }]));
    await expect(service.deleteNotice({ id: 'u1', permissions: [] } as any, 'n1')).rejects.toThrow(ForbiddenException);

    db.select.mockReturnValueOnce(makeSelectChain([{ id: 'n1', authorId: 'u1' }]));
    const res = await service.deleteNotice({ id: 'u1', permissions: [] } as any, 'n1');
    expect(res.success).toBe(true);
    expect(db.delete).toHaveBeenCalled();
  });
});
