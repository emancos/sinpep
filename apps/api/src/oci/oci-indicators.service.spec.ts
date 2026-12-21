import { BadRequestException, NotFoundException } from '@nestjs/common';
import { OciIndicatorsService } from './oci-indicators.service';

describe('OciIndicatorsService', () => {
  const createMockDb = (
    selectResponses: any[][] = [],
    updateReturning: any[] = [],
    insertReturning: any[] = [],
  ) => {
    let callIdx = 0;
    const makeSelectChain = () => {
      const response = selectResponses[callIdx++] ?? [];
      const chain: any = {
        from: jest.fn(() => chain),
        where: jest.fn(() => chain),
        limit: jest.fn(() => Promise.resolve(response)),
        orderBy: jest.fn(() => Promise.resolve(response)),
        then: (resolve: any) => resolve(response),
      };
      return chain;
    };

    const updateChain: any = {
      set: jest.fn(() => updateChain),
      where: jest.fn(() => updateChain),
      returning: jest.fn(() => Promise.resolve(updateReturning)),
    };

    const insertChain: any = {
      values: jest.fn(() => insertChain),
      returning: jest.fn(() => Promise.resolve(insertReturning)),
    };

    return {
      select: jest.fn(() => makeSelectChain()),
      update: jest.fn(() => updateChain),
      insert: jest.fn(() => insertChain),
      _updateChain: updateChain,
      _insertChain: insertChain,
    };
  };

  const mockCatalogService = {
    ensureCatalogSeeded: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('listParTargets', () => {
    it('should list targets sorted with MUNICIPAL first and fallback defaults', async () => {
      const defs = [
        {
          id: 'def-reg',
          sigtapCode: '0901010014',
          formattedCode: '09.01.01.001-4',
          name: 'OCI ONCO',
          specialtyArea: 'ONCOLOGIA',
          defaultExecutionScope: 'REGIONAL_EXTERNA',
          sigtapValue: '500.00',
        },
        {
          id: 'def-mun',
          sigtapCode: '0902010018',
          formattedCode: '09.02.01.001-8',
          name: 'OCI CARDIO',
          specialtyArea: 'CARDIOLOGIA',
          defaultExecutionScope: 'MUNICIPAL',
          sigtapValue: '250.00',
        },
      ];
      const targets = [
        {
          id: 't-1',
          ociDefinitionId: 'def-mun',
          competency: '2026-12',
          plannedQuantity: 20,
          offeredSlots: 25,
          plannedBudget: '5000.00',
          notes: 'Meta mensal',
        },
      ];
      const db = createMockDb([defs, targets]);
      const service = new OciIndicatorsService(db as any, mockCatalogService as any);

      const res = await service.listParTargets('2026-12');

      expect(mockCatalogService.ensureCatalogSeeded).toHaveBeenCalled();
      expect(res.competency).toBe('2026-12');
      expect(res.items[0].ociDefinitionId).toBe('def-mun');
      expect(res.items[0].plannedQuantity).toBe(20);
      expect(res.items[1].ociDefinitionId).toBe('def-reg');
      expect(res.items[1].plannedQuantity).toBe(0);
      expect(res.items[1].plannedBudget).toBe('0.00');
    });

    it('should default to current competency when invalid/omitted', async () => {
      const db = createMockDb([[], []]);
      const service = new OciIndicatorsService(db as any, mockCatalogService as any);

      const res = await service.listParTargets('invalid');
      expect(res.competency).toMatch(/^\d{4}-\d{2}$/);
    });
  });

  describe('upsertParTarget', () => {
    it('should reject invalid competency format', async () => {
      const db = createMockDb();
      const service = new OciIndicatorsService(db as any, mockCatalogService as any);

      await expect(
        service.upsertParTarget({ id: 'u1' } as any, {
          ociDefinitionId: 'def-1',
          competency: '202612',
          plannedQuantity: 10,
          offeredSlots: 15,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException when OCI definition does not exist', async () => {
      const db = createMockDb([[]]);
      const service = new OciIndicatorsService(db as any, mockCatalogService as any);

      await expect(
        service.upsertParTarget({ id: 'u1' } as any, {
          ociDefinitionId: 'missing',
          competency: '2026-12',
          plannedQuantity: 10,
          offeredSlots: 15,
        }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should update existing PAR target and compute budget automatically', async () => {
      const updated = { id: 't-1', plannedQuantity: 10, plannedBudget: '2500.00' };
      const db = createMockDb(
        [[{ id: 'def-1', sigtapValue: '250.00' }], [{ id: 't-1' }]],
        [updated],
      );
      const service = new OciIndicatorsService(db as any, mockCatalogService as any);

      const res = await service.upsertParTarget({ id: 'u1' } as any, {
        ociDefinitionId: 'def-1',
        competency: '2026-12',
        plannedQuantity: 10,
        offeredSlots: 12,
        notes: '  Ajustado  ',
      });

      expect(res).toEqual(updated);
      expect(db._updateChain.set).toHaveBeenCalledWith(
        expect.objectContaining({
          plannedQuantity: 10,
          offeredSlots: 12,
          plannedBudget: '2500.00',
          notes: 'Ajustado',
        }),
      );
    });

    it('should insert new PAR target with explicit plannedBudget', async () => {
      const created = { id: 't-new', plannedBudget: '9999.99' };
      const db = createMockDb(
        [[{ id: 'def-1', sigtapValue: '100.00' }], []],
        [],
        [created],
      );
      const service = new OciIndicatorsService(db as any, mockCatalogService as any);

      const res = await service.upsertParTarget({ id: 'u1' } as any, {
        ociDefinitionId: 'def-1',
        competency: '2026-12',
        plannedQuantity: 10,
        offeredSlots: 12,
        plannedBudget: '9999.99',
      });

      expect(res).toEqual(created);
      expect(db._insertChain.values).toHaveBeenCalledWith(
        expect.objectContaining({
          ociDefinitionId: 'def-1',
          competency: '2026-12',
          plannedBudget: '9999.99',
          createdByUserId: 'u1',
        }),
      );
    });
  });

  describe('getPmaeIndicators', () => {
    it('should compute indicators, lead times, outcomes, and byOci breakdown', async () => {
      const defs = [
        {
          id: 'def-cardio',
          formattedCode: '09.02.01.001-8',
          name: 'OCI CARDIO',
          specialtyArea: 'CARDIOLOGIA',
          defaultExecutionScope: 'MUNICIPAL',
          slaDays: 60,
        },
        {
          id: 'def-onco',
          formattedCode: '09.01.01.001-4',
          name: 'OCI ONCO',
          specialtyArea: 'ONCOLOGIA',
          defaultExecutionScope: 'REGIONAL_EXTERNA',
          slaDays: 30,
        },
      ];
      const episodes = [
        {
          id: 'ep-1',
          ociDefinitionId: 'def-cardio',
          executionScope: 'MUNICIPAL',
          status: 'FATURADA',
          outcomeType: 'ALTA_APS',
          createdAt: '2026-12-01T00:00:00Z',
          concludedAt: '2026-12-11T00:00:00Z',
          billingCompetency: '2026-12',
          apacStartCompetency: '2026-12',
        },
        {
          id: 'ep-2',
          ociDefinitionId: 'def-onco',
          executionScope: 'REGIONAL_EXTERNA',
          status: 'CONCLUIDA',
          outcomeType: 'PARAIBA_CONTRA_CANCER',
          createdAt: '2026-11-01T00:00:00Z',
          concludedAt: '2026-12-15T00:00:00Z', // 44 days > 30 SLA
          billingCompetency: null,
          apacStartCompetency: null,
        },
        {
          id: 'ep-3',
          ociDefinitionId: 'def-cardio',
          executionScope: 'MUNICIPAL',
          status: 'SOLICITADA',
          outcomeType: null,
          createdAt: '2026-12-05T00:00:00Z',
          concludedAt: null,
          billingCompetency: null,
          apacStartCompetency: null,
        },
        {
          id: 'ep-other-month',
          ociDefinitionId: 'def-cardio',
          executionScope: 'MUNICIPAL',
          status: 'SOLICITADA',
          outcomeType: null,
          createdAt: '2026-01-01T00:00:00Z',
          concludedAt: null,
          billingCompetency: null,
          apacStartCompetency: null,
        },
      ];
      const items = [
        { id: 'i1', episodeId: 'ep-1', status: 'REALIZADO', absenceCount: 1 },
        { id: 'i2', episodeId: 'ep-3', status: 'PENDENTE', absenceCount: 0 },
      ];
      const targets = [
        { id: 't1', ociDefinitionId: 'def-cardio', plannedQuantity: 10, offeredSlots: 15 },
        { id: 't2', ociDefinitionId: 'def-onco', plannedQuantity: 5, offeredSlots: 5 },
      ];

      const db = createMockDb([defs, episodes, items, targets]);
      const service = new OciIndicatorsService(db as any, mockCatalogService as any);

      const res = await service.getPmaeIndicators({ competency: '2026-12' });

      expect(res.competency).toBe('2026-12');
      expect(res.scopeBreakdown).toEqual({ municipal: 2, regional: 1, total: 3 });
      expect(res.outcomes.ALTA_APS).toBe(1);
      expect(res.outcomes.PARAIBA_CONTRA_CANCER).toBe(1);
      expect(res.leadTime.concludedCount).toBe(2);
      expect(res.leadTime.oncologyAvgDays).toBe(44);
      expect(res.leadTime.otherSpecialtiesAvgDays).toBe(10);
      expect(res.leadTime.withinSlaRate).toBe(50);
      expect(res.byOci).toHaveLength(2);
      expect(res.byOci[0].executionScope).toBe('MUNICIPAL');
    });

    it('should apply executionScope and specialtyArea filters and handle empty results', async () => {
      const defs = [
        {
          id: 'def-cardio',
          formattedCode: '09.02.01.001-8',
          name: 'OCI CARDIO',
          specialtyArea: 'CARDIOLOGIA',
          defaultExecutionScope: 'MUNICIPAL',
          slaDays: 60,
        },
      ];
      const db = createMockDb([defs, [], [], []]);
      const service = new OciIndicatorsService(db as any, mockCatalogService as any);

      const res = await service.getPmaeIndicators({
        competency: '2026-12',
        executionScope: 'MUNICIPAL',
        specialtyArea: 'CARDIOLOGIA',
      });

      expect(res.leadTime.withinSlaRate).toBe(100);
      expect(res.leadTime.overallAvgDays).toBe(0);
      expect(res.byOci).toHaveLength(1);
    });
  });
});
