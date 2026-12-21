import { NotFoundException } from '@nestjs/common';
import { HealthAgentsService } from './health-agents.service';

describe('HealthAgentsService', () => {
  const createMockDb = () => {
    const returning = jest.fn();
    const values = jest.fn(() => ({ returning }));
    const whereUpdate = jest.fn().mockResolvedValue(undefined);
    const set = jest.fn(() => ({ where: whereUpdate }));
    const whereDelete = jest.fn(() => ({ returning }));

    return {
      insert: jest.fn(() => ({ values })),
      update: jest.fn(() => ({ set })),
      delete: jest.fn(() => ({ where: whereDelete })),
      query: {
        healthAgents: {
          findMany: jest.fn(),
          findFirst: jest.fn(),
        },
      },
      _mocks: { returning, values, set, whereUpdate, whereDelete },
    } as any;
  };

  it('creates a health agent and returns findOne result', async () => {
    const db = createMockDb();
    db._mocks.returning.mockResolvedValue([{ id: 'ha-1' }]);
    db.query.healthAgents.findFirst.mockResolvedValue({ id: 'ha-1', name: 'Maria', isActive: true });

    const service = new HealthAgentsService(db);
    const res = await service.create({ name: 'Maria', healthCenterId: 'hc-1' } as any);

    expect(db.insert).toHaveBeenCalled();
    expect(res).toEqual({ id: 'ha-1', name: 'Maria', isActive: true });
  });

  it('findAll filters, sorts by name or healthCenter, and paginates', async () => {
    const db = createMockDb();
    db.query.healthAgents.findMany.mockResolvedValue([
      { id: '1', name: 'Zoe', healthCenter: { name: 'UBS B' } },
      { id: '2', name: 'Ana', healthCenter: { name: 'UBS A' } },
      { id: '3', name: 'Bia', healthCenter: { name: 'UBS C' } },
    ]);

    const service = new HealthAgentsService(db);
    const ascRes = await service.findAll({
      page: 1,
      limit: 2,
      sortBy: 'healthCenter',
      sortOrder: 'asc',
      search: 'a',
      healthCenterId: 'hc-1',
    } as any);
    expect(ascRes.total).toBe(3);
    expect(ascRes.data.map((x: any) => x.id)).toEqual(['2', '1']);

    const descRes = await service.findAll({
      page: 1,
      limit: 10,
      sortBy: 'name',
      sortOrder: 'desc',
      includeInactive: 'true',
    } as any);
    expect(descRes.data.map((x: any) => x.name)).toEqual(['Zoe', 'Bia', 'Ana']);
  });

  it('findOne throws NotFoundException when missing', async () => {
    const db = createMockDb();
    db.query.healthAgents.findFirst.mockResolvedValue(null);
    const service = new HealthAgentsService(db);
    await expect(service.findOne('missing')).rejects.toThrow(NotFoundException);
  });

  it('updates, toggles active, and removes a health agent', async () => {
    const db = createMockDb();
    db.query.healthAgents.findFirst
      .mockResolvedValueOnce({ id: 'ha-1', isActive: true })
      .mockResolvedValueOnce({ id: 'ha-1', name: 'Novo', isActive: false })
      .mockResolvedValueOnce({ id: 'ha-1', isActive: true })
      .mockResolvedValueOnce({ id: 'ha-1', isActive: false })
      .mockResolvedValueOnce({ id: 'ha-1', isActive: false });
    db._mocks.returning.mockResolvedValue([{ id: 'ha-1' }]);

    const service = new HealthAgentsService(db);
    const updated = await service.update('ha-1', { name: 'Novo', active: false } as any);
    expect(updated.isActive).toBe(false);

    const toggled = await service.toggleActive('ha-1');
    expect(toggled.isActive).toBe(false);

    const deleted = await service.remove('ha-1');
    expect(deleted).toEqual({ id: 'ha-1' });
  });
});
