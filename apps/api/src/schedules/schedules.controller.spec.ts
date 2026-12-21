import { Test, TestingModule } from '@nestjs/testing';
import { SchedulesController } from './schedules.controller';
import { SchedulesService } from './schedules.service';

describe('SchedulesController', () => {
  let controller: SchedulesController;

  const mockSchedulesService = {
    getDependencies: jest.fn(),
    findAll: jest.fn(),
    getAvailableSlots: jest.fn(),
    checkConflicts: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    toggleActive: jest.fn(),
    toggleBlockDate: jest.fn(),
    delete: jest.fn(),
    bookSlot: jest.fn(),
  };

  const mockReq: any = {
    user: {
      id: 'user-1',
      name: 'Admin',
      activeProfileName: 'Administrador',
      permissions: ['admin:access'],
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      controllers: [SchedulesController],
      providers: [{ provide: SchedulesService, useValue: mockSchedulesService }],
    }).compile();

    controller = module.get<SchedulesController>(SchedulesController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('getDependencies should forward all query filters to service', async () => {
    mockSchedulesService.getDependencies.mockResolvedValue({ healthCenters: [] });

    const res = await controller.getDependencies('hc-1', 'proc-1', 'grp-1', 'doc-1', '225120', 'CONSULTA');

    expect(res).toEqual({ healthCenters: [] });
    expect(mockSchedulesService.getDependencies).toHaveBeenCalledWith({
      healthCenterId: 'hc-1',
      procedureId: 'proc-1',
      procedureGroupId: 'grp-1',
      doctorId: 'doc-1',
      cbo: '225120',
      scheduleType: 'CONSULTA',
    });
  });

  it('findAll should forward user and filters to service', async () => {
    mockSchedulesService.findAll.mockResolvedValue([]);

    const res = await controller.findAll(mockReq, 'hc-1', 'proc-1', 'doc-1', 'true');

    expect(res).toEqual([]);
    expect(mockSchedulesService.findAll).toHaveBeenCalledWith(mockReq.user, {
      healthCenterId: 'hc-1',
      procedureId: 'proc-1',
      doctorId: 'doc-1',
      activeOnly: 'true',
    });
  });

  it('getAvailableSlots should forward user, procedureId and filters to service', async () => {
    mockSchedulesService.getAvailableSlots.mockResolvedValue([]);

    const res = await controller.getAvailableSlots(mockReq, 'proc-1', 'grp-1', 'hc-1', '2026-12-10');

    expect(res).toEqual([]);
    expect(mockSchedulesService.getAvailableSlots).toHaveBeenCalledWith(mockReq.user, 'proc-1', {
      procedureGroupId: 'grp-1',
      executingHealthCenterId: 'hc-1',
      date: '2026-12-10',
    });
  });

  describe('checkConflicts (GET)', () => {
    it('should return empty conflicts when required query params are missing', async () => {
      const res = await controller.checkConflicts(undefined, '2026-12-01', '2026-12-31', '08:00', '12:00');
      expect(res).toEqual({ hasBlockingConflict: false, hasWarning: false, conflicts: [] });
      expect(mockSchedulesService.checkConflicts).not.toHaveBeenCalled();
    });

    it('should parse comma-separated daysOfWeek and delegate to service', async () => {
      mockSchedulesService.checkConflicts.mockResolvedValue({
        hasBlockingConflict: false,
        hasWarning: false,
        conflicts: [],
      });

      await controller.checkConflicts(
        'doc-1',
        '2026-12-01',
        '2026-12-31',
        '08:00',
        '12:00',
        'SEGUNDA, QUARTA, ',
        'sch-1',
      );

      expect(mockSchedulesService.checkConflicts).toHaveBeenCalledWith({
        doctorId: 'doc-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        startTime: '08:00',
        endTime: '12:00',
        daysOfWeek: ['SEGUNDA', 'QUARTA'],
        excludeScheduleId: 'sch-1',
      });
    });

    it('should handle omitted daysOfWeek as empty array', async () => {
      mockSchedulesService.checkConflicts.mockResolvedValue({
        hasBlockingConflict: false,
        hasWarning: false,
        conflicts: [],
      });

      await controller.checkConflicts('doc-1', '2026-12-01', '2026-12-31', '08:00', '12:00');

      expect(mockSchedulesService.checkConflicts).toHaveBeenCalledWith(
        expect.objectContaining({ daysOfWeek: [] }),
      );
    });
  });

  describe('checkConflictsPost (POST)', () => {
    it('should return empty conflicts when required body fields are missing', async () => {
      const res = await controller.checkConflictsPost({ doctorId: 'doc-1' });
      expect(res).toEqual({ hasBlockingConflict: false, hasWarning: false, conflicts: [] });
      expect(mockSchedulesService.checkConflicts).not.toHaveBeenCalled();
    });

    it('should handle array daysOfWeek and esusHits array', async () => {
      mockSchedulesService.checkConflicts.mockResolvedValue({
        hasBlockingConflict: false,
        hasWarning: true,
        conflicts: [],
      });

      const hits = [{ dtMarcacao: '2026-12-07' }];
      await controller.checkConflictsPost({
        doctorId: 'doc-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        startTime: '08:00',
        endTime: '12:00',
        daysOfWeek: [' SEGUNDA ', ''],
        excludeScheduleId: 'sch-2',
        esusHits: hits,
      });

      expect(mockSchedulesService.checkConflicts).toHaveBeenCalledWith({
        doctorId: 'doc-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        startTime: '08:00',
        endTime: '12:00',
        daysOfWeek: ['SEGUNDA'],
        excludeScheduleId: 'sch-2',
        esusHits: hits,
      });
    });

    it('should handle string daysOfWeek and non-array esusHits', async () => {
      mockSchedulesService.checkConflicts.mockResolvedValue({
        hasBlockingConflict: false,
        hasWarning: false,
        conflicts: [],
      });

      await controller.checkConflictsPost({
        doctorId: 'doc-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        startTime: '08:00',
        endTime: '12:00',
        daysOfWeek: 'TERCA, QUINTA',
        esusHits: null as any,
      });

      expect(mockSchedulesService.checkConflicts).toHaveBeenCalledWith({
        doctorId: 'doc-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        startTime: '08:00',
        endTime: '12:00',
        daysOfWeek: ['TERCA', 'QUINTA'],
        excludeScheduleId: undefined,
        esusHits: undefined,
      });
    });

    it('should handle undefined daysOfWeek as empty array', async () => {
      mockSchedulesService.checkConflicts.mockResolvedValue({
        hasBlockingConflict: false,
        hasWarning: false,
        conflicts: [],
      });

      await controller.checkConflictsPost({
        doctorId: 'doc-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        startTime: '08:00',
        endTime: '12:00',
      });

      expect(mockSchedulesService.checkConflicts).toHaveBeenCalledWith(
        expect.objectContaining({ daysOfWeek: [] }),
      );
    });
  });

  it('findOne should delegate to service', async () => {
    mockSchedulesService.findOne.mockResolvedValue({ id: 'sch-1' });
    const res = await controller.findOne('sch-1', mockReq);
    expect(res).toEqual({ id: 'sch-1' });
    expect(mockSchedulesService.findOne).toHaveBeenCalledWith('sch-1', mockReq.user);
  });

  it('create should delegate to service', async () => {
    const dto: any = { executingHealthCenterId: 'hc-1' };
    mockSchedulesService.create.mockResolvedValue({ id: 'sch-new' });
    const res = await controller.create(dto, mockReq);
    expect(res).toEqual({ id: 'sch-new' });
    expect(mockSchedulesService.create).toHaveBeenCalledWith(dto, mockReq.user);
  });

  it('update should delegate to service', async () => {
    const dto: any = { notes: 'Updated' };
    mockSchedulesService.update.mockResolvedValue({ id: 'sch-1' });
    const res = await controller.update('sch-1', dto, mockReq);
    expect(res).toEqual({ id: 'sch-1' });
    expect(mockSchedulesService.update).toHaveBeenCalledWith('sch-1', dto, mockReq.user);
  });

  it('toggleActive should delegate to service', async () => {
    mockSchedulesService.toggleActive.mockResolvedValue({ id: 'sch-1', isActive: false });
    const res = await controller.toggleActive('sch-1', mockReq);
    expect(res).toEqual({ id: 'sch-1', isActive: false });
    expect(mockSchedulesService.toggleActive).toHaveBeenCalledWith('sch-1', mockReq.user);
  });

  it('toggleBlockDate should delegate to service', async () => {
    mockSchedulesService.toggleBlockDate.mockResolvedValue({
      id: 'sch-1',
      blockedDates: ['2026-12-25'],
      isBlocked: true,
    });
    const res = await controller.toggleBlockDate('sch-1', '2026-12-25', mockReq);
    expect(res).toEqual({ id: 'sch-1', blockedDates: ['2026-12-25'], isBlocked: true });
    expect(mockSchedulesService.toggleBlockDate).toHaveBeenCalledWith('sch-1', '2026-12-25', mockReq.user);
  });

  it('delete should delegate to service', async () => {
    mockSchedulesService.delete.mockResolvedValue({ success: true, revertedRequestsCount: 0 });
    const res = await controller.delete('sch-1', mockReq);
    expect(res).toEqual({ success: true, revertedRequestsCount: 0 });
    expect(mockSchedulesService.delete).toHaveBeenCalledWith('sch-1', mockReq.user);
  });

  it('bookSlot should delegate to service', async () => {
    const dto: any = { slotId: 'slot-1', regulationRequestId: 'req-1' };
    mockSchedulesService.bookSlot.mockResolvedValue({ success: true });
    const res = await controller.bookSlot(dto, mockReq);
    expect(res).toEqual({ success: true });
    expect(mockSchedulesService.bookSlot).toHaveBeenCalledWith(dto, mockReq.user);
  });
});
