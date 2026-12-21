import { Test, TestingModule } from '@nestjs/testing';
import { ProceduresController } from './procedures.controller';
import { ProceduresService } from './procedures.service';

describe('ProceduresController', () => {
  let controller: ProceduresController;

  const mockProceduresService = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    toggleActive: jest.fn(),
    searchIntegraSus: jest.fn(),
    getGroupQuotasMatrix: jest.fn(),
    getProcedureQuotasMatrix: jest.fn(),
    autoDistributeGroupQuotas: jest.fn(),
    autoDistributeQuotas: jest.fn(),
    rebalanceGroupQuotas: jest.fn(),
    rebalanceQuotas: jest.fn(),
    updateExecutingGroupOffer: jest.fn(),
    reallocateIdleVacancies: jest.fn(),
    getReallocationHistory: jest.fn(),
    getExecutingOffers: jest.fn(),
    updateExecutingOffer: jest.fn(),
    getPreparation: jest.fn(),
    savePreparation: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProceduresController],
      providers: [
        { provide: ProceduresService, useValue: mockProceduresService },
      ],
    }).compile();

    controller = module.get<ProceduresController>(ProceduresController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should create procedure', async () => {
    const data = { code: '01', name: 'Proc' };
    mockProceduresService.create.mockResolvedValue({ id: 'p1', ...data });
    const res = await controller.create(data);
    expect(mockProceduresService.create).toHaveBeenCalledWith(data);
    expect(res).toEqual({ id: 'p1', ...data });
  });

  it('should findAll procedures', async () => {
    const query = { page: 1, limit: 10 };
    mockProceduresService.findAll.mockResolvedValue({ data: [], total: 0 });
    const res = await controller.findAll(query);
    expect(mockProceduresService.findAll).toHaveBeenCalledWith(query);
    expect(res).toEqual({ data: [], total: 0 });
  });

  it('should search integra-sus with query or empty string', async () => {
    mockProceduresService.searchIntegraSus.mockResolvedValue([]);
    await controller.searchIntegraSus('rx');
    expect(mockProceduresService.searchIntegraSus).toHaveBeenCalledWith('rx');

    await controller.searchIntegraSus('');
    expect(mockProceduresService.searchIntegraSus).toHaveBeenCalledWith('');
  });

  describe('getQuotasMatrix', () => {
    it('should delegate to getGroupQuotasMatrix when procedureGroupId is provided', async () => {
      mockProceduresService.getGroupQuotasMatrix.mockResolvedValue({ group: true });
      const res = await controller.getQuotasMatrix('hc1', undefined, 'grp1');
      expect(mockProceduresService.getGroupQuotasMatrix).toHaveBeenCalledWith('hc1', 'grp1');
      expect(res).toEqual({ group: true });
    });

    it('should delegate to getProcedureQuotasMatrix when procedureGroupId is absent', async () => {
      mockProceduresService.getProcedureQuotasMatrix.mockResolvedValue({ proc: true });
      const res = await controller.getQuotasMatrix('hc1', 'p1', undefined);
      expect(mockProceduresService.getProcedureQuotasMatrix).toHaveBeenCalledWith('hc1', 'p1');
      expect(res).toEqual({ proc: true });
    });
  });

  describe('distributeAuto', () => {
    it('should delegate to autoDistributeGroupQuotas when procedureGroupId is provided', async () => {
      mockProceduresService.autoDistributeGroupQuotas.mockResolvedValue({ ok: true });
      await controller.distributeAuto({
        executingHealthCenterId: 'hc1',
        procedureGroupId: 'grp1',
        totalCapacity: 100,
        applyToAllProcedures: true,
      });
      expect(mockProceduresService.autoDistributeGroupQuotas).toHaveBeenCalledWith('hc1', 'grp1', 100, true);

      await controller.distributeAuto({
        executingHealthCenterId: 'hc1',
        procedureGroupId: 'grp1',
      });
      expect(mockProceduresService.autoDistributeGroupQuotas).toHaveBeenCalledWith('hc1', 'grp1', undefined, false);
    });

    it('should delegate to autoDistributeQuotas when procedureGroupId is absent', async () => {
      mockProceduresService.autoDistributeQuotas.mockResolvedValue({ ok: true });
      await controller.distributeAuto({
        executingHealthCenterId: 'hc1',
        procedureId: 'p1',
        totalCapacity: 50,
      });
      expect(mockProceduresService.autoDistributeQuotas).toHaveBeenCalledWith('hc1', 'p1', 50);
    });
  });

  describe('rebalance', () => {
    it('should delegate to rebalanceGroupQuotas when procedureGroupId is provided', async () => {
      mockProceduresService.rebalanceGroupQuotas.mockResolvedValue({ ok: true });
      await controller.rebalance({
        executingHealthCenterId: 'hc1',
        procedureGroupId: 'grp1',
        solicitingHealthCenterId: 'sol1',
        monthlyQuota: 20,
        applyToAllProcedures: true,
      });
      expect(mockProceduresService.rebalanceGroupQuotas).toHaveBeenCalledWith('hc1', 'grp1', 'sol1', 20, true);

      await controller.rebalance({
        executingHealthCenterId: 'hc1',
        procedureGroupId: 'grp1',
        solicitingHealthCenterId: 'sol1',
        monthlyQuota: 20,
      });
      expect(mockProceduresService.rebalanceGroupQuotas).toHaveBeenCalledWith('hc1', 'grp1', 'sol1', 20, false);
    });

    it('should delegate to rebalanceQuotas when procedureGroupId is absent', async () => {
      mockProceduresService.rebalanceQuotas.mockResolvedValue({ ok: true });
      await controller.rebalance({
        executingHealthCenterId: 'hc1',
        procedureId: 'p1',
        solicitingHealthCenterId: 'sol1',
        monthlyQuota: 15,
      });
      expect(mockProceduresService.rebalanceQuotas).toHaveBeenCalledWith('hc1', 'p1', 'sol1', 15);
    });
  });

  it('should updateExecutingGroupOffer with defaults and explicit values', async () => {
    mockProceduresService.updateExecutingGroupOffer.mockResolvedValue({ id: 'o1' });
    await controller.updateExecutingGroupOffer('hc1', {
      procedureGroupId: 'grp1',
      monthlyQuantity: 40,
    });
    expect(mockProceduresService.updateExecutingGroupOffer).toHaveBeenCalledWith('hc1', 'grp1', 40, true, false);

    await controller.updateExecutingGroupOffer('hc1', {
      procedureGroupId: 'grp1',
      monthlyQuantity: 40,
      isOffered: false,
      applyToAllProcedures: true,
    });
    expect(mockProceduresService.updateExecutingGroupOffer).toHaveBeenCalledWith('hc1', 'grp1', 40, false, true);
  });

  it('should previewReallocateIdle with dryRun true', async () => {
    const body = { executingHealthCenterId: 'hc1', procedureId: 'p1', strategy: 'DEMAND_QUEUE' as const };
    mockProceduresService.reallocateIdleVacancies.mockResolvedValue({ dryRun: true });
    const res = await controller.previewReallocateIdle(body);
    expect(mockProceduresService.reallocateIdleVacancies).toHaveBeenCalledWith({
      ...body,
      dryRun: true,
    });
    expect(res).toEqual({ dryRun: true });
  });

  it('should executeReallocateIdle with dryRun false and triggeredBy MANUAL', async () => {
    const body = { executingHealthCenterId: 'hc1', procedureId: 'p1', justification: 'Need' };
    mockProceduresService.reallocateIdleVacancies.mockResolvedValue({ dryRun: false });
    const res = await controller.executeReallocateIdle(body);
    expect(mockProceduresService.reallocateIdleVacancies).toHaveBeenCalledWith({
      ...body,
      dryRun: false,
      triggeredBy: 'MANUAL',
    });
    expect(res).toEqual({ dryRun: false });
  });

  it('should getReallocationHistory with default and custom limit', async () => {
    mockProceduresService.getReallocationHistory.mockResolvedValue([]);
    await controller.getReallocationHistory('hc1');
    expect(mockProceduresService.getReallocationHistory).toHaveBeenCalledWith('hc1', 20);

    await controller.getReallocationHistory('hc1', 50);
    expect(mockProceduresService.getReallocationHistory).toHaveBeenCalledWith('hc1', 50);
  });

  it('should getExecutingOffers with includeInactive boolean conversion', async () => {
    mockProceduresService.getExecutingOffers.mockResolvedValue([]);
    await controller.getExecutingOffers('hc1', 'grp1', 'true');
    expect(mockProceduresService.getExecutingOffers).toHaveBeenCalledWith('hc1', 'grp1', true);

    await controller.getExecutingOffers('hc1', undefined, undefined);
    expect(mockProceduresService.getExecutingOffers).toHaveBeenCalledWith('hc1', undefined, false);
  });

  it('should updateExecutingOffer', async () => {
    mockProceduresService.updateExecutingOffer.mockResolvedValue({ id: 'off1' });
    await controller.updateExecutingOffer('hc1', {
      procedureId: 'p1',
      monthlyQuantity: 30,
      isOffered: true,
    });
    expect(mockProceduresService.updateExecutingOffer).toHaveBeenCalledWith('hc1', 'p1', 30, true);
  });

  it('should get and save preparation', async () => {
    mockProceduresService.getPreparation.mockResolvedValue({ title: 'Jejum' });
    expect(await controller.getPreparation('p1')).toEqual({ title: 'Jejum' });
    expect(mockProceduresService.getPreparation).toHaveBeenCalledWith('p1');

    mockProceduresService.savePreparation.mockResolvedValue({ title: 'Novo' });
    expect(await controller.savePreparation('p1', { title: 'Novo' })).toEqual({ title: 'Novo' });
    expect(mockProceduresService.savePreparation).toHaveBeenCalledWith('p1', { title: 'Novo' });
  });

  it('should handle CRUD and toggleActive', async () => {
    mockProceduresService.findOne.mockResolvedValue({ id: 'p1' });
    expect(await controller.findOne('p1')).toEqual({ id: 'p1' });

    mockProceduresService.update.mockResolvedValue({ id: 'p1', name: 'Upd' });
    expect(await controller.update('p1', { name: 'Upd' })).toEqual({ id: 'p1', name: 'Upd' });

    mockProceduresService.remove.mockResolvedValue(undefined);
    await controller.remove('p1');
    expect(mockProceduresService.remove).toHaveBeenCalledWith('p1');

    mockProceduresService.toggleActive.mockResolvedValue({ id: 'p1', isActive: false });
    expect(await controller.toggleActive('p1')).toEqual({ id: 'p1', isActive: false });
  });
});
