import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ProcedureQuotasService } from './procedure-quotas.service';

describe('ProcedureQuotasService', () => {
  let service: ProcedureQuotasService;

  const mockDb = {
    query: {
      procedures: { findMany: jest.fn(), findFirst: jest.fn() },
      procedureGroups: { findFirst: jest.fn() },
      healthCenters: { findMany: jest.fn(), findFirst: jest.fn() },
      healthCenterProcedures: { findMany: jest.fn(), findFirst: jest.fn() },
      healthCenterProcedureGroups: { findMany: jest.fn(), findFirst: jest.fn() },
      procedureSolicitorQuotas: { findMany: jest.fn(), findFirst: jest.fn() },
      procedureGroupSolicitorQuotas: { findMany: jest.fn(), findFirst: jest.fn() },
      regulationRequests: { findMany: jest.fn() },
      quotaReallocations: { findMany: jest.fn() },
    },
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  const setupInsertChain = (returningResult?: any[]) => {
    const returning = jest.fn().mockResolvedValue(returningResult ?? []);
    const values = jest.fn().mockReturnValue({ returning });
    mockDb.insert.mockReturnValue({ values });
    return { values, returning };
  };

  const setupUpdateChain = (returningResult?: any[]) => {
    const returning = jest.fn().mockResolvedValue(returningResult ?? []);
    const where = jest.fn().mockReturnValue({ returning });
    const set = jest.fn().mockReturnValue({ where });
    mockDb.update.mockReturnValue({ set });
    return { set, where, returning };
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    setupInsertChain();
    setupUpdateChain();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProcedureQuotasService,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
      ],
    }).compile();

    service = module.get<ProcedureQuotasService>(ProcedureQuotasService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('getExecutingOffers', () => {
    it('should merge procedures with existing and missing offers', async () => {
      mockDb.query.procedures.findMany.mockResolvedValue([
        { id: 'p1', name: 'Proc 1' },
        { id: 'p2', name: 'Proc 2' },
      ]);
      mockDb.query.healthCenterProcedures.findMany.mockResolvedValue([
        { id: 'off-1', procedureId: 'p1', monthlyQuantity: 40, isOffered: false },
      ]);

      const result = await service.getExecutingOffers('hc-exec', 'grp-1', false);

      expect(result).toEqual([
        {
          id: 'p1',
          name: 'Proc 1',
          monthlyQuantity: 40,
          isOffered: false,
          healthCenterProcedureId: 'off-1',
        },
        {
          id: 'p2',
          name: 'Proc 2',
          monthlyQuantity: 0,
          isOffered: true,
          healthCenterProcedureId: undefined,
        },
      ]);
    });

    it('should pass undefined where when includeInactive is true and groupId is omitted', async () => {
      mockDb.query.procedures.findMany.mockResolvedValue([]);
      mockDb.query.healthCenterProcedures.findMany.mockResolvedValue([]);

      await service.getExecutingOffers('hc-exec', undefined, true);

      expect(mockDb.query.procedures.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: undefined }),
      );
    });
  });

  describe('updateExecutingOffer', () => {
    it('should update existing offer', async () => {
      mockDb.query.healthCenterProcedures.findFirst.mockResolvedValue({ id: 'off-1' });
      const updated = { id: 'off-1', monthlyQuantity: 25, isOffered: true };
      setupUpdateChain([updated]);

      const result = await service.updateExecutingOffer('hc-exec', 'p1', 25, true);
      expect(result).toEqual(updated);
      expect(mockDb.update).toHaveBeenCalledTimes(1);
    });

    it('should insert new offer when none exists', async () => {
      mockDb.query.healthCenterProcedures.findFirst.mockResolvedValue(null);
      const created = { id: 'off-new', monthlyQuantity: 15, isOffered: false };
      setupInsertChain([created]);

      const result = await service.updateExecutingOffer('hc-exec', 'p1', 15, false);
      expect(result).toEqual(created);
      expect(mockDb.insert).toHaveBeenCalledTimes(1);
    });
  });

  describe('getProcedureQuotasMatrix', () => {
    it('should build quotas matrix with allocated and unallocated totals', async () => {
      mockDb.query.healthCenters.findFirst.mockResolvedValue({ id: 'hc-exec', name: 'Hospital Central' });
      mockDb.query.healthCenterProcedures.findFirst.mockResolvedValue({ monthlyQuantity: 100, isOffered: true });
      mockDb.query.healthCenters.findMany.mockResolvedValue([
        { id: 'sol-1', name: 'UBS A', cnes: '111' },
        { id: 'sol-2', name: 'UBS B', cnes: '222' },
      ]);
      mockDb.query.procedureSolicitorQuotas.findMany.mockResolvedValue([
        { solicitingHealthCenterId: 'sol-1', monthlyQuota: 60, usedQuota: 10, isManualAdjustment: true },
      ]);

      const result = await service.getProcedureQuotasMatrix('hc-exec', 'p1');

      expect(result).toEqual({
        executingHealthCenterId: 'hc-exec',
        executingHealthCenterName: 'Hospital Central',
        procedureId: 'p1',
        totalCapacity: 100,
        allocatedTotal: 60,
        unallocated: 40,
        isOffered: true,
        solicitors: [
          {
            solicitingHealthCenterId: 'sol-1',
            solicitingHealthCenterName: 'UBS A',
            solicitingHealthCenterCnes: '111',
            monthlyQuota: 60,
            usedQuota: 10,
            isManualAdjustment: true,
          },
          {
            solicitingHealthCenterId: 'sol-2',
            solicitingHealthCenterName: 'UBS B',
            solicitingHealthCenterCnes: '222',
            monthlyQuota: 0,
            usedQuota: 0,
            isManualAdjustment: false,
          },
        ],
      });
    });

    it('should default capacity to 0 and isOffered to true when offer is missing', async () => {
      mockDb.query.healthCenters.findFirst.mockResolvedValue(null);
      mockDb.query.healthCenterProcedures.findFirst.mockResolvedValue(null);
      mockDb.query.healthCenters.findMany.mockResolvedValue([]);
      mockDb.query.procedureSolicitorQuotas.findMany.mockResolvedValue([]);

      const result = await service.getProcedureQuotasMatrix('hc-exec', 'p1');
      expect(result.totalCapacity).toBe(0);
      expect(result.isOffered).toBe(true);
      expect(result.allocatedTotal).toBe(0);
    });
  });

  describe('autoDistributeQuotas', () => {
    it('should distribute existing offer capacity across solicitors (update and insert)', async () => {
      mockDb.query.healthCenterProcedures.findFirst
        .mockResolvedValueOnce({ monthlyQuantity: 10 }) // offer lookup
        .mockResolvedValueOnce({ monthlyQuantity: 10, isOffered: true }); // matrix lookup
      mockDb.query.healthCenters.findMany
        .mockResolvedValueOnce([
          { id: 'sol-1', name: 'UBS A', cnes: '1' },
          { id: 'sol-2', name: 'UBS B', cnes: '2' },
          { id: 'sol-3', name: 'UBS C', cnes: '3' },
        ])
        .mockResolvedValueOnce([]);
      mockDb.query.procedureSolicitorQuotas.findFirst
        .mockResolvedValueOnce({ id: 'q1' })
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(null);
      mockDb.query.healthCenters.findFirst.mockResolvedValue({ id: 'hc-exec', name: 'Exec' });
      mockDb.query.procedureSolicitorQuotas.findMany.mockResolvedValue([]);

      const result = await service.autoDistributeQuotas('hc-exec', 'p1');

      expect(result.executingHealthCenterId).toBe('hc-exec');
      expect(mockDb.update).toHaveBeenCalledTimes(1);
      expect(mockDb.insert).toHaveBeenCalledTimes(2);
    });

    it('should update executing offer when totalCapacityOverride is provided and return early if no solicitors', async () => {
      const updateOfferSpy = jest.spyOn(service, 'updateExecutingOffer').mockResolvedValue({} as any);
      mockDb.query.healthCenters.findMany.mockResolvedValue([]);
      mockDb.query.healthCenters.findFirst.mockResolvedValue({ id: 'hc-exec', name: 'Exec' });
      mockDb.query.healthCenterProcedures.findFirst.mockResolvedValue({ monthlyQuantity: 30, isOffered: true });
      mockDb.query.procedureSolicitorQuotas.findMany.mockResolvedValue([]);

      const result = await service.autoDistributeQuotas('hc-exec', 'p1', 30);

      expect(updateOfferSpy).toHaveBeenCalledWith('hc-exec', 'p1', 30, true);
      expect(result.solicitors).toEqual([]);
    });
  });

  describe('updateExecutingGroupOffer', () => {
    it('should update existing group offer and apply to all procedures when requested', async () => {
      mockDb.query.healthCenterProcedureGroups.findFirst.mockResolvedValue({ id: 'go-1' });
      const updated = { id: 'go-1', monthlyQuantity: 50, isOffered: true };
      setupUpdateChain([updated]);
      mockDb.query.procedures.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
      const updateOfferSpy = jest.spyOn(service, 'updateExecutingOffer').mockResolvedValue({} as any);

      const result = await service.updateExecutingGroupOffer('hc-exec', 'grp-1', 50, true, true);

      expect(result).toEqual(updated);
      expect(updateOfferSpy).toHaveBeenCalledTimes(2);
      expect(updateOfferSpy).toHaveBeenCalledWith('hc-exec', 'p1', 50, true);
      expect(updateOfferSpy).toHaveBeenCalledWith('hc-exec', 'p2', 50, true);
    });

    it('should insert new group offer when none exists', async () => {
      mockDb.query.healthCenterProcedureGroups.findFirst.mockResolvedValue(null);
      const created = { id: 'go-new', monthlyQuantity: 20, isOffered: false };
      setupInsertChain([created]);

      const result = await service.updateExecutingGroupOffer('hc-exec', 'grp-1', 20, false);

      expect(result).toEqual(created);
      expect(mockDb.insert).toHaveBeenCalledTimes(1);
    });
  });

  describe('getGroupQuotasMatrix', () => {
    it('should return group quotas matrix with procedure count and totals', async () => {
      mockDb.query.healthCenters.findFirst.mockResolvedValue({ id: 'hc-exec', name: 'Hospital' });
      mockDb.query.procedureGroups.findFirst.mockResolvedValue({ id: 'grp-1', name: 'Exames' });
      mockDb.query.procedures.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
      mockDb.query.healthCenterProcedureGroups.findFirst.mockResolvedValue({ monthlyQuantity: 80, isOffered: false });
      mockDb.query.healthCenters.findMany.mockResolvedValue([
        { id: 'sol-1', name: 'UBS A', cnes: '111' },
        { id: 'sol-2', name: 'UBS B', cnes: '222' },
      ]);
      mockDb.query.procedureGroupSolicitorQuotas.findMany.mockResolvedValue([
        { solicitingHealthCenterId: 'sol-1', monthlyQuota: 30, usedQuota: 5, isManualAdjustment: true },
      ]);

      const result = await service.getGroupQuotasMatrix('hc-exec', 'grp-1');

      expect(result).toEqual({
        executingHealthCenterId: 'hc-exec',
        executingHealthCenterName: 'Hospital',
        procedureGroupId: 'grp-1',
        procedureGroupName: 'Exames',
        proceduresCount: 2,
        totalCapacity: 80,
        allocatedTotal: 30,
        unallocated: 50,
        isOffered: false,
        solicitors: [
          {
            solicitingHealthCenterId: 'sol-1',
            solicitingHealthCenterName: 'UBS A',
            solicitingHealthCenterCnes: '111',
            monthlyQuota: 30,
            usedQuota: 5,
            isManualAdjustment: true,
          },
          {
            solicitingHealthCenterId: 'sol-2',
            solicitingHealthCenterName: 'UBS B',
            solicitingHealthCenterCnes: '222',
            monthlyQuota: 0,
            usedQuota: 0,
            isManualAdjustment: false,
          },
        ],
      });
    });
  });

  describe('autoDistributeGroupQuotas', () => {
    it('should distribute group quotas and cascade to procedures when applyToAllProcedures is true', async () => {
      const updateGroupOfferSpy = jest.spyOn(service, 'updateExecutingGroupOffer').mockResolvedValue({} as any);
      const autoDistProcSpy = jest.spyOn(service, 'autoDistributeQuotas').mockResolvedValue({} as any);
      const getGroupMatrixSpy = jest.spyOn(service, 'getGroupQuotasMatrix').mockResolvedValue({ ok: true } as any);

      mockDb.query.healthCenters.findMany.mockResolvedValue([
        { id: 'sol-1', name: 'UBS A' },
        { id: 'sol-2', name: 'UBS B' },
      ]);
      mockDb.query.procedureGroupSolicitorQuotas.findFirst
        .mockResolvedValueOnce({ id: 'gq-1' })
        .mockResolvedValueOnce(null);
      mockDb.query.procedures.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);

      const result = await service.autoDistributeGroupQuotas('hc-exec', 'grp-1', 15, true);

      expect(updateGroupOfferSpy).toHaveBeenCalledWith('hc-exec', 'grp-1', 15, true, true);
      expect(mockDb.update).toHaveBeenCalledTimes(1);
      expect(mockDb.insert).toHaveBeenCalledTimes(1);
      expect(autoDistProcSpy).toHaveBeenCalledTimes(2);
      expect(getGroupMatrixSpy).toHaveBeenCalledWith('hc-exec', 'grp-1');
      expect(result).toEqual({ ok: true });
    });

    it('should read capacity from offer and return early when no solicitors exist', async () => {
      mockDb.query.healthCenterProcedureGroups.findFirst.mockResolvedValue({ monthlyQuantity: 40 });
      mockDb.query.healthCenters.findMany.mockResolvedValue([]);
      const getGroupMatrixSpy = jest.spyOn(service, 'getGroupQuotasMatrix').mockResolvedValue({ empty: true } as any);

      const result = await service.autoDistributeGroupQuotas('hc-exec', 'grp-1');

      expect(getGroupMatrixSpy).toHaveBeenCalledWith('hc-exec', 'grp-1');
      expect(result).toEqual({ empty: true });
    });
  });

  describe('rebalanceGroupQuotas', () => {
    it('should rebalance group quotas across solicitors and cascade when applyToAllProcedures is true', async () => {
      mockDb.query.healthCenterProcedureGroups.findFirst.mockResolvedValue({ monthlyQuantity: 100 });
      mockDb.query.healthCenters.findMany.mockResolvedValue([
        { id: 'sol-1', name: 'UBS A' },
        { id: 'sol-2', name: 'UBS B' },
        { id: 'sol-3', name: 'UBS C' },
      ]);
      mockDb.query.procedureGroupSolicitorQuotas.findFirst
        .mockResolvedValueOnce({ id: 'gq-1' }) // changed solicitor exists
        .mockResolvedValueOnce({ id: 'gq-2' }) // other 1 exists
        .mockResolvedValueOnce(null); // other 2 inserted
      mockDb.query.procedures.findMany.mockResolvedValue([{ id: 'p1' }]);
      const rebalanceProcSpy = jest.spyOn(service, 'rebalanceQuotas').mockResolvedValue({} as any);
      const getGroupMatrixSpy = jest.spyOn(service, 'getGroupQuotasMatrix').mockResolvedValue({ rebalanced: true } as any);

      const result = await service.rebalanceGroupQuotas('hc-exec', 'grp-1', 'sol-1', 45, true);

      expect(mockDb.update).toHaveBeenCalledTimes(2);
      expect(mockDb.insert).toHaveBeenCalledTimes(1);
      expect(rebalanceProcSpy).toHaveBeenCalledWith('hc-exec', 'p1', 'sol-1', 45);
      expect(getGroupMatrixSpy).toHaveBeenCalledWith('hc-exec', 'grp-1');
      expect(result).toEqual({ rebalanced: true });
    });

    it('should insert changed solicitor quota when missing and handle no other solicitors', async () => {
      mockDb.query.healthCenterProcedureGroups.findFirst.mockResolvedValue({ monthlyQuantity: 50 });
      mockDb.query.healthCenters.findMany.mockResolvedValue([{ id: 'sol-1', name: 'UBS A' }]);
      mockDb.query.procedureGroupSolicitorQuotas.findFirst.mockResolvedValue(null);
      jest.spyOn(service, 'getGroupQuotasMatrix').mockResolvedValue({ ok: true } as any);

      await service.rebalanceGroupQuotas('hc-exec', 'grp-1', 'sol-1', 80, false);

      expect(mockDb.insert).toHaveBeenCalledTimes(1);
    });
  });

  describe('rebalanceQuotas', () => {
    it('should rebalance procedure quotas with existing and new entries', async () => {
      mockDb.query.healthCenterProcedures.findFirst.mockResolvedValue({ monthlyQuantity: 100 });
      mockDb.query.healthCenters.findMany.mockResolvedValue([
        { id: 'sol-1', name: 'UBS A' },
        { id: 'sol-2', name: 'UBS B' },
        { id: 'sol-3', name: 'UBS C' },
      ]);
      mockDb.query.procedureSolicitorQuotas.findFirst
        .mockResolvedValueOnce({ id: 'q-1' }) // changed exists
        .mockResolvedValueOnce({ id: 'q-2' }) // other 1 exists
        .mockResolvedValueOnce(null); // other 2 inserted
      jest.spyOn(service, 'getProcedureQuotasMatrix').mockResolvedValue({ rebalanced: true } as any);

      const result = await service.rebalanceQuotas('hc-exec', 'p1', 'sol-1', 35);

      expect(result).toEqual({ rebalanced: true });
      expect(mockDb.update).toHaveBeenCalledTimes(2);
      expect(mockDb.insert).toHaveBeenCalledTimes(1);
    });

    it('should insert changed solicitor quota when missing', async () => {
      mockDb.query.healthCenterProcedures.findFirst.mockResolvedValue({ monthlyQuantity: 50 });
      mockDb.query.healthCenters.findMany.mockResolvedValue([{ id: 'sol-1', name: 'UBS A' }]);
      mockDb.query.procedureSolicitorQuotas.findFirst.mockResolvedValue(null);
      jest.spyOn(service, 'getProcedureQuotasMatrix').mockResolvedValue({ ok: true } as any);

      await service.rebalanceQuotas('hc-exec', 'p1', 'sol-1', 20);

      expect(mockDb.insert).toHaveBeenCalledTimes(1);
    });
  });

  describe('reallocateIdleVacancies', () => {
    it('should throw BadRequestException when neither procedureId nor procedureGroupId is provided', async () => {
      await expect(
        service.reallocateIdleVacancies({ executingHealthCenterId: 'hc-exec' }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException when executing health center does not exist', async () => {
      mockDb.query.healthCenters.findFirst.mockResolvedValue(null);
      await expect(
        service.reallocateIdleVacancies({ executingHealthCenterId: 'missing', procedureId: 'p1' }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should simulate reallocation in dryRun mode with DEMAND_QUEUE strategy without persisting', async () => {
      mockDb.query.healthCenters.findFirst.mockResolvedValue({ id: 'hc-exec', name: 'Hospital' });
      mockDb.query.healthCenters.findMany.mockResolvedValue([
        { id: 'sol-1', name: 'UBS Ociosa', cnes: '1' },
        { id: 'sol-2', name: 'UBS Fila 1', cnes: '2' },
        { id: 'sol-3', name: 'UBS Fila 2', cnes: '3' },
      ]);
      mockDb.query.procedureSolicitorQuotas.findMany.mockResolvedValue([
        { solicitingHealthCenterId: 'sol-1', monthlyQuota: 20, usedQuota: 5 }, // surplus 15 - margin 2 = 13
        { solicitingHealthCenterId: 'sol-2', monthlyQuota: 5, usedQuota: 5 }, // balance 0, pending 3 -> unmet 3
        { solicitingHealthCenterId: 'sol-3', monthlyQuota: 5, usedQuota: 5 }, // balance 0, pending 2 -> unmet 2
      ]);
      mockDb.query.regulationRequests.findMany.mockResolvedValue([
        { id: 'r1', requestingHealthCenterId: 'sol-2' },
        { id: 'r2', requestingHealthCenterId: 'sol-2' },
        { id: 'r3', requestingHealthCenterId: 'sol-2' },
        { id: 'r4', requestingHealthCenterId: 'sol-3' },
        { id: 'r5', requestingHealthCenterId: 'sol-3' },
      ]);

      const result = await service.reallocateIdleVacancies({
        executingHealthCenterId: 'hc-exec',
        procedureId: 'p1',
        strategy: 'DEMAND_QUEUE',
        safetyMarginPerUnit: 2,
        dryRun: true,
      });

      expect(result.success).toBe(true);
      expect(result.dryRun).toBe(true);
      expect(result.totalIdlePool).toBe(13);
      expect(result.reallocatedSlots).toBe(13);
      expect(result.sourceSolicitors).toHaveLength(1);
      expect(result.targetSolicitors).toHaveLength(2);
      expect(mockDb.update).not.toHaveBeenCalled();
      expect(mockDb.insert).not.toHaveBeenCalled();
    });

    it('should persist procedure reallocation (update source, update & insert targets, insert audit)', async () => {
      mockDb.query.healthCenters.findFirst.mockResolvedValue({ id: 'hc-exec', name: 'Hospital' });
      mockDb.query.healthCenters.findMany.mockResolvedValue([
        { id: 'sol-1', name: 'UBS Ociosa', cnes: '1' },
        { id: 'sol-2', name: 'UBS Target Existing', cnes: '2' },
        { id: 'sol-3', name: 'UBS Target New', cnes: '3' },
      ]);
      mockDb.query.procedureSolicitorQuotas.findMany.mockResolvedValue([
        { solicitingHealthCenterId: 'sol-1', monthlyQuota: 10, usedQuota: 0 },
        { solicitingHealthCenterId: 'sol-2', monthlyQuota: 2, usedQuota: 2 },
      ]);
      // No pending requests -> triggers fallback to non-source solicitors
      mockDb.query.regulationRequests.findMany.mockResolvedValue([]);

      mockDb.query.procedureSolicitorQuotas.findFirst
        .mockResolvedValueOnce({ id: 'q-src-1' }) // source sol-1 exists
        .mockResolvedValueOnce({ id: 'q-tgt-2' }) // target sol-2 exists
        .mockResolvedValueOnce(null); // target sol-3 inserted

      const result = await service.reallocateIdleVacancies({
        executingHealthCenterId: 'hc-exec',
        procedureId: 'p1',
        strategy: 'DEMAND_QUEUE',
        dryRun: false,
      });

      expect(result.reallocatedSlots).toBe(10);
      // 1 update for source + 1 update for existing target = 2
      expect(mockDb.update).toHaveBeenCalledTimes(2);
      // 1 insert for new target + 1 insert for quotaReallocations = 2
      expect(mockDb.insert).toHaveBeenCalledTimes(2);
    });

    it('should persist group reallocation with EQUAL strategy', async () => {
      mockDb.query.healthCenters.findFirst.mockResolvedValue({ id: 'hc-exec', name: 'Hospital' });
      mockDb.query.healthCenters.findMany.mockResolvedValue([
        { id: 'sol-1', name: 'UBS Ociosa', cnes: '1' },
        { id: 'sol-2', name: 'UBS Target Existing', cnes: '2' },
        { id: 'sol-3', name: 'UBS Target New', cnes: '3' },
      ]);
      mockDb.query.procedureGroupSolicitorQuotas.findMany.mockResolvedValue([
        { solicitingHealthCenterId: 'sol-1', monthlyQuota: 12, usedQuota: 2 },
        { solicitingHealthCenterId: 'sol-2', monthlyQuota: 5, usedQuota: 5 },
      ]);
      mockDb.query.regulationRequests.findMany.mockResolvedValue([]);

      mockDb.query.procedureGroupSolicitorQuotas.findFirst
        .mockResolvedValueOnce({ id: 'gq-src-1' }) // source exists
        .mockResolvedValueOnce({ id: 'gq-tgt-2' }) // target 1 exists
        .mockResolvedValueOnce(null); // target 2 inserted

      const result = await service.reallocateIdleVacancies({
        executingHealthCenterId: 'hc-exec',
        procedureGroupId: 'grp-1',
        strategy: 'EQUAL',
        dryRun: false,
        triggeredBy: 'SCHEDULED_AUTOMATIC',
      });

      expect(result.reallocatedSlots).toBe(10);
      expect(mockDb.update).toHaveBeenCalledTimes(2);
      expect(mockDb.insert).toHaveBeenCalledTimes(2);
    });
  });

  describe('getReallocationHistory', () => {
    it('should fetch history filtered by executingHealthCenterId and custom limit', async () => {
      const rows = [{ id: 'hist-1' }];
      mockDb.query.quotaReallocations.findMany.mockResolvedValue(rows);

      const result = await service.getReallocationHistory('hc-exec', 10);

      expect(result).toEqual(rows);
      expect(mockDb.query.quotaReallocations.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.anything(),
          limit: 10,
        }),
      );
    });

    it('should fetch history without filter and default limit 20', async () => {
      mockDb.query.quotaReallocations.findMany.mockResolvedValue([]);

      const result = await service.getReallocationHistory();

      expect(result).toEqual([]);
      expect(mockDb.query.quotaReallocations.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: undefined,
          limit: 20,
        }),
      );
    });
  });
});
