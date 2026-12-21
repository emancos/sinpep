import { AutoSchedulingController } from './auto-scheduling.controller';

describe('AutoSchedulingController', () => {
  let controller: AutoSchedulingController;
  let mockService: any;

  beforeEach(() => {
    mockService = {
      getWaitingList: jest.fn().mockResolvedValue({ items: [], total: 0 }),
      getRules: jest.fn().mockResolvedValue([]),
      createRule: jest.fn().mockResolvedValue({ id: 'r-1' }),
      updateRule: jest.fn().mockResolvedValue({ id: 'r-1' }),
      deleteRule: jest.fn().mockResolvedValue({ deleted: true }),
      simulate: jest.fn().mockResolvedValue({ matched: [] }),
      execute: jest.fn().mockResolvedValue({ runId: 'run-1' }),
      getRuns: jest.fn().mockResolvedValue([]),
    };
    controller = new AutoSchedulingController(mockService);
  });

  it('deve delegar getWaitingList com conversão de parâmetros numéricos e defaults', async () => {
    await controller.getWaitingList({
      page: '2',
      limit: '50',
      procedureId: 'p-1',
      procedureGroupId: 'g-1',
      specialtyId: 's-1',
      priority: 'URGENTE',
      requestingHealthCenterId: 'hc-1',
      search: 'Maria',
      minWaitingDays: '5',
      maxWaitingDays: '30',
    });

    expect(mockService.getWaitingList).toHaveBeenCalledWith({
      page: 2,
      limit: 50,
      procedureId: 'p-1',
      procedureGroupId: 'g-1',
      specialtyId: 's-1',
      priority: 'URGENTE',
      requestingHealthCenterId: 'hc-1',
      search: 'Maria',
      minWaitingDays: 5,
      maxWaitingDays: 30,
    });
  });

  it('deve aplicar fallback para valores NaN ou ausentes em getWaitingList', async () => {
    await controller.getWaitingList({
      page: 'abc',
      limit: 'xyz',
      minWaitingDays: 'bad',
      maxWaitingDays: 'bad',
    });

    expect(mockService.getWaitingList).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
      procedureId: undefined,
      procedureGroupId: undefined,
      specialtyId: undefined,
      priority: undefined,
      requestingHealthCenterId: undefined,
      search: undefined,
      minWaitingDays: undefined,
      maxWaitingDays: undefined,
    });
  });

  it('deve delegar CRUD de regras, simulação, execução e histórico de runs', async () => {
    const user = { id: 'u-1' };
    await controller.getRules();
    await controller.createRule({ ruleName: 'Regra 1' });
    await controller.updateRule('r-1', { isActive: false });
    await controller.deleteRule('r-1');
    await controller.simulate({ procedureId: 'p-1' });
    await controller.execute({ assignments: [] }, { user });
    await controller.getRuns();

    expect(mockService.getRules).toHaveBeenCalled();
    expect(mockService.createRule).toHaveBeenCalledWith({ ruleName: 'Regra 1' });
    expect(mockService.updateRule).toHaveBeenCalledWith('r-1', { isActive: false });
    expect(mockService.deleteRule).toHaveBeenCalledWith('r-1');
    expect(mockService.simulate).toHaveBeenCalledWith({ procedureId: 'p-1' });
    expect(mockService.execute).toHaveBeenCalledWith({ assignments: [] }, user);
    expect(mockService.getRuns).toHaveBeenCalled();
  });
});
