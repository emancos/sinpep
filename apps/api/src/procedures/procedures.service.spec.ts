import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ProceduresService } from './procedures.service';
import { IntegraSusService } from '../integra-sus/integra-sus.service';
import { ProcedureQuotasService } from './procedure-quotas.service';

describe('ProceduresService', () => {
  let service: ProceduresService;

  const mockDb = {
    query: {
      procedures: { findMany: jest.fn(), findFirst: jest.fn() },
      procedurePreparations: { findFirst: jest.fn() },
    },
    select: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  const mockIntegraSusService = {
    searchProcedures: jest.fn(),
  };

  const mockQuotasService = {
    getExecutingOffers: jest.fn(),
    updateExecutingOffer: jest.fn(),
    getProcedureQuotasMatrix: jest.fn(),
    autoDistributeQuotas: jest.fn(),
    updateExecutingGroupOffer: jest.fn(),
    getGroupQuotasMatrix: jest.fn(),
    autoDistributeGroupQuotas: jest.fn(),
    rebalanceGroupQuotas: jest.fn(),
    rebalanceQuotas: jest.fn(),
    reallocateIdleVacancies: jest.fn(),
    getReallocationHistory: jest.fn(),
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

  const setupDeleteChain = () => {
    const where = jest.fn().mockResolvedValue(undefined);
    mockDb.delete.mockReturnValue({ where });
    return { where };
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProceduresService,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
        { provide: IntegraSusService, useValue: mockIntegraSusService },
        { provide: ProcedureQuotasService, useValue: mockQuotasService },
      ],
    }).compile();

    service = module.get<ProceduresService>(ProceduresService);
  });

  it('should be defined and also work without injected ProcedureQuotasService', async () => {
    expect(service).toBeDefined();

    const fallbackModule: TestingModule = await Test.createTestingModule({
      providers: [
        ProceduresService,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
        { provide: IntegraSusService, useValue: mockIntegraSusService },
      ],
    }).compile();
    const fallbackService = fallbackModule.get<ProceduresService>(ProceduresService);
    expect(fallbackService).toBeDefined();
  });

  describe('findAll', () => {
    it('should return paginated active procedures by default', async () => {
      const items = [{ id: 'p1', name: 'Raio X' }];
      mockDb.query.procedures.findMany
        .mockResolvedValueOnce(items)
        .mockResolvedValueOnce(items);

      const result = await service.findAll({});

      expect(result).toEqual({ data: items, total: 1 });
      expect(mockDb.query.procedures.findMany).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          limit: 50,
          offset: 0,
          where: expect.anything(),
        }),
      );
    });

    it('should support includeInactive, procedureGroupId, search, requestingHealthCenterId and pagination', async () => {
      const items = [{ id: 'p1', name: 'Consulta' }];
      mockDb.query.procedures.findMany
        .mockResolvedValueOnce(items)
        .mockResolvedValueOnce([items[0], { id: 'p2' }]);

      const result = await service.findAll({
        page: 2,
        limit: 10,
        search: ' 03.01 ',
        includeInactive: 'true',
        procedureGroupId: 'grp-1',
        requestingHealthCenterId: 'hc-req-1',
      });

      expect(result).toEqual({ data: items, total: 2 });
      expect(mockDb.query.procedures.findMany).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          limit: 10,
          offset: 10,
          where: expect.anything(),
        }),
      );
    });

    it('should pass undefined where clause when includeInactive is true and no other filters', async () => {
      mockDb.query.procedures.findMany
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]);

      const result = await service.findAll({ includeInactive: 'true' });

      expect(result).toEqual({ data: [], total: 0 });
      expect(mockDb.query.procedures.findMany).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          where: undefined,
        }),
      );
    });
  });

  describe('findOne', () => {
    it('should return procedure when found', async () => {
      const proc = { id: 'p1', name: 'Raio X' };
      mockDb.query.procedures.findFirst.mockResolvedValue(proc);

      const result = await service.findOne('p1');
      expect(result).toEqual(proc);
    });

    it('should throw NotFoundException when not found', async () => {
      mockDb.query.procedures.findFirst.mockResolvedValue(null);
      await expect(service.findOne('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('should create procedure with default values', async () => {
      const created = { id: 'p1', code: '01', name: 'Proc' };
      const { values } = setupInsertChain([created]);

      const result = await service.create({ code: '01', name: 'Proc', procedureGroupId: 'g1' });

      expect(result).toEqual(created);
      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({
          code: '01',
          name: 'Proc',
          genderAllowed: 'AMBOS',
          minAge: 0,
          maxAge: 120,
          requiresRegulation: true,
          maxReturns: 1,
          requestIntervalDays: 30,
          consumptionType: 'POR_PACIENTE',
          sigtapValue: '0.00',
          regulatorRespectsQuota: true,
          viewScheduleFirstTimeDays: 10,
          viewScheduleReturnDays: 15,
          viewScheduleRegulatorDays: 60,
          viewScheduleAutoDays: 30,
          releaseScheduleFirstTimeDays: 1,
          releaseScheduleReturnDays: 10,
          releaseScheduleRegulatorDays: 0,
          releaseScheduleAutoDays: 15,
        }),
      );
    });

    it('should create procedure with explicit values', async () => {
      const created = { id: 'p2', code: '02', name: 'Custom' };
      const { values } = setupInsertChain([created]);

      const result = await service.create({
        code: '02',
        name: 'Custom',
        procedureGroupId: 'g1',
        genderAllowed: 'FEMININO',
        minAge: '18',
        maxAge: '65',
        requiresRegulation: false,
        maxReturns: '3',
        requestIntervalDays: '15',
        consumptionType: 'POR_PROCEDIMENTO',
        sigtapValue: 45.5,
        regulatorRespectsQuota: false,
        viewScheduleFirstTimeDays: '5',
        viewScheduleReturnDays: '7',
        viewScheduleRegulatorDays: '30',
        viewScheduleAutoDays: '20',
        releaseScheduleFirstTimeDays: '2',
        releaseScheduleReturnDays: '4',
        releaseScheduleRegulatorDays: '1',
        releaseScheduleAutoDays: '8',
      });

      expect(result).toEqual(created);
      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({
          genderAllowed: 'FEMININO',
          minAge: 18,
          maxAge: 65,
          requiresRegulation: false,
          maxReturns: 3,
          requestIntervalDays: 15,
          consumptionType: 'POR_PROCEDIMENTO',
          sigtapValue: '45.5',
          regulatorRespectsQuota: false,
          viewScheduleFirstTimeDays: 5,
          viewScheduleReturnDays: 7,
          viewScheduleRegulatorDays: 30,
          viewScheduleAutoDays: 20,
          releaseScheduleFirstTimeDays: 2,
          releaseScheduleReturnDays: 4,
          releaseScheduleRegulatorDays: 1,
          releaseScheduleAutoDays: 8,
        }),
      );
    });
  });

  describe('update', () => {
    it('should update procedure and coerce all numeric/string fields', async () => {
      mockDb.query.procedures.findFirst.mockResolvedValue({ id: 'p1' });
      const updated = { id: 'p1', name: 'Updated' };
      const { set } = setupUpdateChain([updated]);

      const result = await service.update('p1', {
        name: 'Updated',
        minAge: '10',
        maxAge: '80',
        maxReturns: '2',
        requestIntervalDays: '60',
        sigtapValue: 100,
        viewScheduleFirstTimeDays: '12',
        viewScheduleReturnDays: '14',
        viewScheduleRegulatorDays: '45',
        viewScheduleAutoDays: '25',
        releaseScheduleFirstTimeDays: '3',
        releaseScheduleReturnDays: '6',
        releaseScheduleRegulatorDays: '2',
        releaseScheduleAutoDays: '9',
      });

      expect(result).toEqual(updated);
      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Updated',
          minAge: 10,
          maxAge: 80,
          maxReturns: 2,
          requestIntervalDays: 60,
          sigtapValue: '100',
          viewScheduleFirstTimeDays: 12,
          viewScheduleReturnDays: 14,
          viewScheduleRegulatorDays: 45,
          viewScheduleAutoDays: 25,
          releaseScheduleFirstTimeDays: 3,
          releaseScheduleReturnDays: 6,
          releaseScheduleRegulatorDays: 2,
          releaseScheduleAutoDays: 9,
        }),
      );
    });

    it('should update procedure with minimal fields without optional coercions', async () => {
      mockDb.query.procedures.findFirst.mockResolvedValue({ id: 'p1' });
      const updated = { id: 'p1', name: 'Minimal' };
      setupUpdateChain([updated]);

      const result = await service.update('p1', { name: 'Minimal' });
      expect(result).toEqual(updated);
    });
  });

  describe('remove', () => {
    it('should throw BadRequestException if procedure is linked to a group', async () => {
      mockDb.query.procedures.findFirst.mockResolvedValue({ id: 'p1', procedureGroupId: 'g1' });

      await expect(service.remove('p1')).rejects.toThrow(BadRequestException);
      expect(mockDb.delete).not.toHaveBeenCalled();
    });

    it('should delete procedure when not linked to a group', async () => {
      mockDb.query.procedures.findFirst.mockResolvedValue({ id: 'p1', procedureGroupId: null });
      setupDeleteChain();

      await service.remove('p1');
      expect(mockDb.delete).toHaveBeenCalledTimes(1);
    });
  });

  describe('toggleActive', () => {
    it('should toggle isActive status', async () => {
      mockDb.query.procedures.findFirst.mockResolvedValue({ id: 'p1', isActive: true });
      const updated = { id: 'p1', isActive: false };
      const { set } = setupUpdateChain([updated]);

      const result = await service.toggleActive('p1');
      expect(result).toEqual(updated);
      expect(set).toHaveBeenCalledWith(expect.objectContaining({ isActive: false }));
    });
  });

  describe('searchIntegraSus', () => {
    it('should delegate to integraSusService.searchProcedures', async () => {
      mockIntegraSusService.searchProcedures.mockResolvedValue([{ code: '01' }]);
      const result = await service.searchIntegraSus('rx');
      expect(mockIntegraSusService.searchProcedures).toHaveBeenCalledWith('rx');
      expect(result).toEqual([{ code: '01' }]);
    });
  });

  describe('preparation', () => {
    it('should return preparation when found and null when absent', async () => {
      mockDb.query.procedurePreparations.findFirst.mockResolvedValueOnce({ id: 'prep1' });
      expect(await service.getPreparation('p1')).toEqual({ id: 'prep1' });

      mockDb.query.procedurePreparations.findFirst.mockResolvedValueOnce(undefined);
      expect(await service.getPreparation('p1')).toBeNull();
    });

    it('should update existing preparation', async () => {
      mockDb.query.procedures.findFirst.mockResolvedValue({ id: 'p1' });
      mockDb.query.procedurePreparations.findFirst.mockResolvedValue({
        id: 'prep1',
        title: 'Old Title',
      });
      const updated = { id: 'prep1', title: 'Old Title', fastingHours: 8 };
      const { set } = setupUpdateChain([updated]);

      const result = await service.savePreparation('p1', {
        contentHtml: '<p>Jejum</p>',
        fastingHours: '8',
        requiresCompanion: true,
        medicationInstructions: 'Manter',
      });

      expect(result).toEqual(updated);
      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Old Title',
          contentHtml: '<p>Jejum</p>',
          fastingHours: 8,
          requiresCompanion: true,
          medicationInstructions: 'Manter',
        }),
      );
    });

    it('should update existing preparation with default values when optional fields omitted', async () => {
      mockDb.query.procedures.findFirst.mockResolvedValue({ id: 'p1' });
      mockDb.query.procedurePreparations.findFirst.mockResolvedValue({
        id: 'prep1',
        title: 'Old Title',
      });
      const { set } = setupUpdateChain([{ id: 'prep1' }]);

      await service.savePreparation('p1', { title: 'New Title' });
      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'New Title',
          contentHtml: '',
          fastingHours: 0,
          requiresCompanion: false,
          medicationInstructions: null,
        }),
      );
    });

    it('should insert new preparation when none exists', async () => {
      mockDb.query.procedures.findFirst.mockResolvedValue({ id: 'p1' });
      mockDb.query.procedurePreparations.findFirst.mockResolvedValue(null);
      const created = { id: 'prep-new', title: 'Instruções de Preparo Clínico' };
      const { values } = setupInsertChain([created]);

      const result = await service.savePreparation('p1', {});

      expect(result).toEqual(created);
      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({
          procedureId: 'p1',
          title: 'Instruções de Preparo Clínico',
          contentHtml: '',
          fastingHours: 0,
          requiresCompanion: false,
          medicationInstructions: null,
        }),
      );
    });

    it('should insert new preparation with explicit values', async () => {
      mockDb.query.procedures.findFirst.mockResolvedValue({ id: 'p1' });
      mockDb.query.procedurePreparations.findFirst.mockResolvedValue(null);
      const created = { id: 'prep-new-2', title: 'Preparo Custom' };
      const { values } = setupInsertChain([created]);

      const result = await service.savePreparation('p1', {
        title: 'Preparo Custom',
        contentHtml: '<p>Agua</p>',
        fastingHours: 12,
        requiresCompanion: true,
        medicationInstructions: 'Suspender',
      });

      expect(result).toEqual(created);
      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Preparo Custom',
          contentHtml: '<p>Agua</p>',
          fastingHours: 12,
          requiresCompanion: true,
          medicationInstructions: 'Suspender',
        }),
      );
    });
  });

  describe('ProcedureQuotasService delegations', () => {
    it('should delegate all quota methods to quotasService', async () => {
      mockQuotasService.getExecutingOffers.mockResolvedValue(['o1']);
      expect(await service.getExecutingOffers('hc1', 'g1', true)).toEqual(['o1']);
      expect(mockQuotasService.getExecutingOffers).toHaveBeenCalledWith('hc1', 'g1', true);

      mockQuotasService.updateExecutingOffer.mockResolvedValue({ id: 'u1' });
      expect(await service.updateExecutingOffer('hc1', 'p1', 10, true)).toEqual({ id: 'u1' });
      expect(mockQuotasService.updateExecutingOffer).toHaveBeenCalledWith('hc1', 'p1', 10, true);

      mockQuotasService.getProcedureQuotasMatrix.mockResolvedValue({ matrix: 1 });
      expect(await service.getProcedureQuotasMatrix('hc1', 'p1')).toEqual({ matrix: 1 });

      mockQuotasService.autoDistributeQuotas.mockResolvedValue({ dist: 1 });
      expect(await service.autoDistributeQuotas('hc1', 'p1', 50)).toEqual({ dist: 1 });

      mockQuotasService.updateExecutingGroupOffer.mockResolvedValue({ grp: 1 });
      expect(await service.updateExecutingGroupOffer('hc1', 'g1', 100, true, true)).toEqual({ grp: 1 });
      expect(mockQuotasService.updateExecutingGroupOffer).toHaveBeenCalledWith('hc1', 'g1', 100, true, true);

      mockQuotasService.getGroupQuotasMatrix.mockResolvedValue({ gmatrix: 1 });
      expect(await service.getGroupQuotasMatrix('hc1', 'g1')).toEqual({ gmatrix: 1 });

      mockQuotasService.autoDistributeGroupQuotas.mockResolvedValue({ gdist: 1 });
      expect(await service.autoDistributeGroupQuotas('hc1', 'g1', 60, true)).toEqual({ gdist: 1 });

      mockQuotasService.rebalanceGroupQuotas.mockResolvedValue({ greb: 1 });
      expect(await service.rebalanceGroupQuotas('hc1', 'g1', 'sol1', 20, true)).toEqual({ greb: 1 });

      mockQuotasService.rebalanceQuotas.mockResolvedValue({ reb: 1 });
      expect(await service.rebalanceQuotas('hc1', 'p1', 'sol1', 15)).toEqual({ reb: 1 });

      mockQuotasService.reallocateIdleVacancies.mockResolvedValue({ success: true });
      expect(await service.reallocateIdleVacancies({ executingHealthCenterId: 'hc1', procedureId: 'p1' })).toEqual({
        success: true,
      });

      mockQuotasService.getReallocationHistory.mockResolvedValue([]);
      expect(await service.getReallocationHistory('hc1', 10)).toEqual([]);
      expect(mockQuotasService.getReallocationHistory).toHaveBeenCalledWith('hc1', 10);
    });
  });
});
