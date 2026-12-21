import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { SchedulesService } from './schedules.service';

describe('SchedulesService - getDependencies and Quotas', () => {
  let service: SchedulesService;

  const mockDb = {
    query: {
      healthCenters: { findMany: jest.fn(), findFirst: jest.fn() },
      procedureGroups: { findMany: jest.fn(), findFirst: jest.fn() },
      procedures: { findMany: jest.fn(), findFirst: jest.fn() },
      doctors: { findMany: jest.fn(), findFirst: jest.fn() },
      specialties: { findMany: jest.fn(), findFirst: jest.fn() },
      healthCenterProcedures: { findMany: jest.fn(), findFirst: jest.fn() },
      procedureSolicitorQuotas: { findMany: jest.fn(), findFirst: jest.fn() },
      healthCenterProcedureGroups: { findMany: jest.fn(), findFirst: jest.fn() },
      procedureGroupSolicitorQuotas: { findMany: jest.fn(), findFirst: jest.fn() },
      schedules: { findMany: jest.fn(), findFirst: jest.fn() },
      scheduleSlots: { findMany: jest.fn(), findFirst: jest.fn() },
      regulationRequests: { findFirst: jest.fn() },
    },
    select: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    transaction: undefined as any,
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    mockDb.transaction = undefined;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SchedulesService,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
      ],
    }).compile();

    service = module.get<SchedulesService>(SchedulesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('should return configured quotas when healthCenterId has pactuadas quotas', async () => {
    const hcId = 'center-123';
    const procWithQuotaId = 'proc-ultrassom';
    const groupWithQuotaId = 'group-usg';

    mockDb.query.healthCenters.findMany.mockResolvedValue([
      { id: hcId, name: 'POLICLÍNICA CENTRAL', cnes: '1234567', stExecutante: true },
    ]);

    mockDb.query.procedureGroups.findMany.mockResolvedValue([
      {
        id: groupWithQuotaId,
        name: 'GRUPO - ULTRASSONOGRAFIA - GERAL',
        groupCode: '02',
        isActive: true,
        procedures: [
          { id: procWithQuotaId, code: '0205020097', name: 'ULTRASSONOGRAFIA DE MAMAS', isActive: true },
        ],
      },
    ]);

    mockDb.query.procedures.findMany.mockResolvedValue([
      { id: procWithQuotaId, code: '0205020097', name: 'ULTRASSONOGRAFIA DE MAMAS', procedureGroupId: groupWithQuotaId, isActive: true },
      { id: 'proc-other', code: '0205020127', name: 'ULTRASSONOGRAFIA DE TIREOIDE', procedureGroupId: groupWithQuotaId, isActive: true },
    ]);

    mockDb.query.doctors.findMany.mockResolvedValue([]);
    mockDb.query.specialties.findMany.mockResolvedValue([
      { id: 'spec-1', name: 'Médico em radiologia e diagnóstico por imagem', cbo: '225320', isActive: true },
    ]);

    mockDb.query.healthCenterProcedures.findMany.mockResolvedValue([
      { procedureId: procWithQuotaId, healthCenterId: hcId, monthlyQuantity: 50, isOffered: true },
    ]);
    mockDb.query.procedureSolicitorQuotas.findMany.mockResolvedValue([
      { procedureId: procWithQuotaId, executingHealthCenterId: hcId, monthlyQuota: 30 },
    ]);
    mockDb.query.healthCenterProcedureGroups.findMany.mockResolvedValue([
      { procedureGroupId: groupWithQuotaId, healthCenterId: hcId, monthlyQuantity: 100, isOffered: true },
    ]);
    mockDb.query.procedureGroupSolicitorQuotas.findMany.mockResolvedValue([]);

    const result = await service.getDependencies({
      healthCenterId: hcId,
      scheduleType: 'EXAME',
    });

    expect(result).toBeDefined();
    expect(result.healthCenters).toHaveLength(1);
    expect(result.procedureGroups).toHaveLength(1);
    expect(result.procedureGroups[0].hasQuota).toBe(true);
    expect(result.procedureGroups[0].label).toContain('[Cota: 100/mês]');

    expect(result.procedures).toHaveLength(2);
    expect(result.procedures[0].id).toBe(procWithQuotaId);
    expect(result.procedures[0].hasQuota).toBe(true);
    expect(result.procedures[0].label).toContain('[Cota: 80/mês]');
    expect(result.procedures[1].id).toBe('proc-other');
    expect(result.procedures[1].hasQuota).toBe(true);
  });

  it('should return empty procedures when health center has no quotas configured for that scheduleType', async () => {
    const hcId = 'center-empty';
    mockDb.query.healthCenters.findMany.mockResolvedValue([
      { id: hcId, name: 'UBS SÃO BENTO', cnes: '7654321', stExecutante: true },
    ]);
    mockDb.query.procedureGroups.findMany.mockResolvedValue([]);
    mockDb.query.procedures.findMany.mockResolvedValue([
      { id: 'proc-cardio', code: '0301010072', name: 'CONSULTA EM CARDIOLOGIA', isActive: true },
    ]);
    mockDb.query.doctors.findMany.mockResolvedValue([]);
    mockDb.query.specialties.findMany.mockResolvedValue([
      { id: 'spec-cardio', name: 'Médico cardiologista', cbo: '225120', isActive: true },
    ]);
    mockDb.query.healthCenterProcedures.findMany.mockResolvedValue([]);
    mockDb.query.procedureSolicitorQuotas.findMany.mockResolvedValue([]);
    mockDb.query.healthCenterProcedureGroups.findMany.mockResolvedValue([]);
    mockDb.query.procedureGroupSolicitorQuotas.findMany.mockResolvedValue([]);

    const result = await service.getDependencies({
      healthCenterId: hcId,
      scheduleType: 'CONSULTA',
    });

    // Como a unidade não possui cotas configuradas, não deve exibir procedimentos
    expect(result.procedures).toHaveLength(0);
    expect(result.cbos).toHaveLength(0);
  });

  it('should return empty procedures when a cardiologist is selected and only dermatology has quota', async () => {
    const hcId = 'center-policlinica';
    const docId = 'doc-cardiologist';

    mockDb.query.healthCenters.findMany.mockResolvedValue([
      { id: hcId, name: 'POLICLÍNICA', cnes: '1122334', stExecutante: true },
    ]);
    mockDb.query.procedureGroups.findMany.mockResolvedValue([]);
    mockDb.query.procedures.findMany.mockResolvedValue([
      { id: 'proc-dermato', code: '0301010080', name: 'CONSULTA EM DERMATOLOGIA', isActive: true },
      { id: 'proc-cardio', code: '0301010072', name: 'CONSULTA EM CARDIOLOGIA', isActive: true },
    ]);

    // Médico cardiologista vinculado à unidade
    mockDb.query.doctors.findMany.mockResolvedValue([
      {
        id: docId,
        crm: '5566',
        crmState: 'PB',
        isActive: true,
        user: {
          id: 'user-doc',
          name: 'Dr. Roberto Cardiologista',
          healthCenterId: hcId,
          userHealthCenters: [],
        },
        doctorSpecialties: [
          {
            specialty: {
              id: 'spec-cardio',
              name: 'Médico cardiologista',
              cbo: '225120',
            },
          },
        ],
        doctorProcedures: [],
      },
    ]);

    mockDb.query.specialties.findMany.mockResolvedValue([
      { id: 'spec-dermato', name: 'Médico dermatologista', cbo: '225135', isActive: true },
      { id: 'spec-cardio', name: 'Médico cardiologista', cbo: '225120', isActive: true },
    ]);

    // Apenas consulta em dermatologia possui cota na unidade executante
    mockDb.query.healthCenterProcedures.findMany.mockResolvedValue([
      { procedureId: 'proc-dermato', healthCenterId: hcId, monthlyQuantity: 30, isOffered: true },
    ]);
    mockDb.query.procedureSolicitorQuotas.findMany.mockResolvedValue([]);
    mockDb.query.healthCenterProcedureGroups.findMany.mockResolvedValue([]);
    mockDb.query.procedureGroupSolicitorQuotas.findMany.mockResolvedValue([]);

    const result = await service.getDependencies({
      healthCenterId: hcId,
      doctorId: docId,
      scheduleType: 'CONSULTA',
    });

    // O médico cardiologista não tem permissão para dermatologia -> select de procedimento deve ficar vazio
    expect(result.procedures).toHaveLength(0);
    expect(result.cbos).toHaveLength(0);
  });

  it('should return the procedure when the doctor has compatible specialty with the configured quota', async () => {
    const hcId = 'center-policlinica';
    const docId = 'doc-cardiologist';

    mockDb.query.healthCenters.findMany.mockResolvedValue([
      { id: hcId, name: 'POLICLÍNICA', cnes: '1122334', stExecutante: true },
    ]);
    mockDb.query.procedureGroups.findMany.mockResolvedValue([]);
    mockDb.query.procedures.findMany.mockResolvedValue([
      { id: 'proc-dermato', code: '0301010080', name: 'CONSULTA EM DERMATOLOGIA', isActive: true },
      { id: 'proc-cardio', code: '0301010072', name: 'CONSULTA EM CARDIOLOGIA', isActive: true },
    ]);

    mockDb.query.doctors.findMany.mockResolvedValue([
      {
        id: docId,
        crm: '5566',
        crmState: 'PB',
        isActive: true,
        user: {
          id: 'user-doc',
          name: 'Dr. Roberto Cardiologista',
          healthCenterId: hcId,
          userHealthCenters: [],
        },
        doctorSpecialties: [
          {
            specialty: {
              id: 'spec-cardio',
              name: 'Médico cardiologista',
              cbo: '225120',
            },
          },
        ],
        doctorProcedures: [],
      },
    ]);

    mockDb.query.specialties.findMany.mockResolvedValue([
      { id: 'spec-dermato', name: 'Médico dermatologista', cbo: '225135', isActive: true },
      { id: 'spec-cardio', name: 'Médico cardiologista', cbo: '225120', isActive: true },
    ]);

    // Unidade tem cota para cardiologia
    mockDb.query.healthCenterProcedures.findMany.mockResolvedValue([
      { procedureId: 'proc-cardio', healthCenterId: hcId, monthlyQuantity: 40, isOffered: true },
    ]);
    mockDb.query.procedureSolicitorQuotas.findMany.mockResolvedValue([]);
    mockDb.query.healthCenterProcedureGroups.findMany.mockResolvedValue([]);
    mockDb.query.procedureGroupSolicitorQuotas.findMany.mockResolvedValue([]);

    const result = await service.getDependencies({
      healthCenterId: hcId,
      doctorId: docId,
      scheduleType: 'CONSULTA',
    });

    expect(result.procedures).toHaveLength(1);
    expect(result.procedures[0].id).toBe('proc-cardio');
    expect(result.cbos).toHaveLength(1);
    expect(result.cbos[0].cbo).toBe('225120');
  });

  it('should validate and throw BadRequestException in create when doctor is not linked to unit', async () => {
    mockDb.query.healthCenters.findFirst.mockResolvedValue({
      id: 'center-1',
      name: 'POLICLÍNICA',
      stExecutante: true,
    });
    mockDb.query.doctors.findFirst.mockResolvedValue({
      id: 'doc-1',
      crm: '9999',
      isActive: true,
      user: {
        id: 'u-1',
        name: 'Dr. Sem Vínculo',
        healthCenterId: 'other-center',
        userHealthCenters: [],
      },
      doctorSpecialties: [{ specialty: { cbo: '225120', name: 'Médico cardiologista' } }],
    });

    const mockUser: any = {
      id: 'admin-1',
      name: 'Admin',
      activeProfileName: 'Administrador',
      permissions: ['admin:access'],
    };

    await expect(
      service.create(
        {
          executingHealthCenterId: 'center-1',
          doctorId: 'doc-1',
          cbo: '225120',
          procedureId: 'proc-1',
          startDate: '2026-11-20',
          endDate: '2026-11-25',
          startTime: '08:00',
          endTime: '12:00',
          daysOfWeek: ['SEGUNDA'],
          firstTimeQuantity: 5,
          firstTimeMinutes: 20,
          returnQuantity: 5,
          returnMinutes: 15,
          regulatorReservedQuantity: 0,
          regulatorReservedMinutes: 0,
          autoSlotSplit: true,
          isLocalSchedule: false,
        },
        mockUser,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('should throw BadRequestException in create when procedure has no quota in executing health center', async () => {
    mockDb.query.healthCenters.findFirst.mockResolvedValue({
      id: 'center-1',
      name: 'POLICLÍNICA',
      stExecutante: true,
    });
    mockDb.query.doctors.findFirst.mockResolvedValue({
      id: 'doc-1',
      crm: '9999',
      isActive: true,
      user: {
        id: 'u-1',
        name: 'Dr. Vinculado',
        healthCenterId: 'center-1',
        userHealthCenters: [],
      },
      doctorSpecialties: [{ specialty: { cbo: '225120', name: 'Médico cardiologista' } }],
      doctorProcedures: [],
    });

    mockDb.query.healthCenterProcedures.findFirst.mockResolvedValue(null);
    mockDb.query.procedureSolicitorQuotas.findFirst.mockResolvedValue(null);
    mockDb.query.procedures.findFirst.mockResolvedValue({
      id: 'proc-sem-cota',
      name: 'CONSULTA EM CARDIOLOGIA',
      procedureGroupId: null,
    });

    const mockUser: any = {
      id: 'admin-1',
      name: 'Admin',
      activeProfileName: 'Administrador',
      permissions: ['admin:access'],
    };

    await expect(
      service.create(
        {
          executingHealthCenterId: 'center-1',
          doctorId: 'doc-1',
          cbo: '225120',
          procedureId: 'proc-sem-cota',
          startDate: '2026-11-20',
          endDate: '2026-11-25',
          startTime: '08:00',
          endTime: '12:00',
          daysOfWeek: ['SEGUNDA'],
          firstTimeQuantity: 5,
          firstTimeMinutes: 20,
          returnQuantity: 5,
          returnMinutes: 15,
          regulatorReservedQuantity: 0,
          regulatorReservedMinutes: 0,
          autoSlotSplit: true,
          isLocalSchedule: false,
        },
        mockUser,
      ),
    ).rejects.toThrow('não possui cotas configuradas');
  });

  it('should include doctors authorized via doctorProcedureGroups when filtering dependencies by procedureGroupId', async () => {
    const hcId = 'center-policlinica';
    const groupId = 'group-usg';
    const procId = 'proc-usg-abdome';

    mockDb.query.healthCenters.findMany.mockResolvedValue([
      { id: hcId, name: 'POLICLÍNICA', cnes: '1122334', stExecutante: true },
    ]);
    mockDb.query.procedureGroups.findMany.mockResolvedValue([
      {
        id: groupId,
        name: 'ULTRASSONOGRAFIA',
        groupCode: '0205',
        isActive: true,
        procedures: [{ id: procId, code: '0205020046', name: 'ULTRASSONOGRAFIA DE ABDOME', procedureGroupId: groupId }],
      },
    ]);
    mockDb.query.procedures.findMany.mockResolvedValue([
      { id: procId, code: '0205020046', name: 'ULTRASSONOGRAFIA DE ABDOME', procedureGroupId: groupId, isActive: true },
    ]);
    mockDb.query.doctors.findMany.mockResolvedValue([
      {
        id: 'doc-usg',
        crm: '7788',
        crmState: 'PB',
        isActive: true,
        user: { id: 'u-usg', name: 'Dr. Ultrassonografista Teste', healthCenterId: hcId, userHealthCenters: [] },
        doctorSpecialties: [{ specialty: { id: 'spec-rad', name: 'Médico em radiologia', cbo: '225320' } }],
        doctorProcedures: [],
        doctorProcedureGroups: [{ procedureGroupId: groupId }],
      },
    ]);
    mockDb.query.specialties.findMany.mockResolvedValue([
      { id: 'spec-rad', name: 'Médico em radiologia', cbo: '225320', isActive: true },
    ]);
    mockDb.query.healthCenterProcedures.findMany.mockResolvedValue([]);
    mockDb.query.procedureSolicitorQuotas.findMany.mockResolvedValue([]);
    mockDb.query.healthCenterProcedureGroups.findMany.mockResolvedValue([
      { procedureGroupId: groupId, healthCenterId: hcId, monthlyQuantity: 50, isOffered: true },
    ]);
    mockDb.query.procedureGroupSolicitorQuotas.findMany.mockResolvedValue([]);

    const result = await service.getDependencies({
      healthCenterId: hcId,
      procedureGroupId: groupId,
      scheduleType: 'EXAME',
    });

    expect(result.doctors).toHaveLength(1);
    expect(result.doctors[0].id).toBe('doc-usg');
  });

  it('should automatically propagate new dates to scheduleSlots, regulationRequests and history when updating schedule date', async () => {
    const mockUser: any = {
      id: 'admin-1',
      name: 'Admin',
      activeProfileName: 'Administrador',
      permissions: ['admin:access'],
    };

    const existingSchedule = {
      id: 'sch-1',
      executingHealthCenterId: 'center-1',
      scheduleType: 'CONSULTA',
      procedureId: 'proc-1',
      procedureGroupId: null,
      doctorId: 'doc-1',
      cbo: '225120',
      enabledProcedureIds: [],
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      startTime: '08:00',
      endTime: '12:00',
      daysOfWeek: ['QUINTA'],
      firstTimeQuantity: 4,
      firstTimeMinutes: 20,
      returnQuantity: 0,
      returnMinutes: 0,
      regulatorReservedQuantity: 0,
      regulatorReservedMinutes: 0,
      autoSlotSplit: true,
      isLocalSchedule: false,
      isActive: true,
      notes: null,
      blockedDates: [],
    };

    const updatedCalls: any[] = [];
    const insertedHistory: any[] = [];

    const txMock: any = {
      query: {
        scheduleSlots: {
          findMany: jest.fn().mockResolvedValue([
            {
              id: 'slot-1',
              scheduleId: 'sch-1',
              date: '2026-12-10',
              time: '08:00',
              status: 'AGENDADO',
              regulationRequestId: 'reg-req-1',
            },
            {
              id: 'slot-2',
              scheduleId: 'sch-1',
              date: '2026-12-10',
              time: '08:20',
              status: 'DISPONIVEL',
              regulationRequestId: null,
            },
          ]),
        },
      },
      update: jest.fn().mockReturnValue({
        set: jest.fn().mockImplementation((payload: any) => {
          updatedCalls.push(payload);
          return { where: jest.fn().mockResolvedValue(undefined) };
        }),
      }),
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockImplementation((payload: any) => {
          insertedHistory.push(payload);
          return Promise.resolve(undefined);
        }),
      }),
    };

    mockDb.transaction = jest.fn().mockImplementation(async (cb: any) => cb(txMock));
    jest.spyOn(service, 'findOne').mockResolvedValue(existingSchedule as any);
    jest.spyOn(service as any, 'validateScheduleEligibility').mockResolvedValue(undefined);
    jest.spyOn(service as any, 'validateAntiConflict').mockResolvedValue(undefined);

    const res = await service.update(
      'sch-1',
      {
        startDate: '2026-12-15',
        endDate: '2026-12-15',
        daysOfWeek: ['TERCA'],
      } as any,
      mockUser,
    );

    expect(res.rescheduledAppointmentsCount).toBe(1);
    expect(updatedCalls).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ date: '2026-12-15', time: '08:00' }),
        expect.objectContaining({ scheduledDate: '2026-12-15', scheduledTime: '08:00' }),
      ]),
    );
    expect(insertedHistory).toHaveLength(1);
    expect(insertedHistory[0]).toEqual(
      expect.objectContaining({
        requestId: 'reg-req-1',
        justification: expect.stringContaining('15/12/2026'),
      }),
    );
  });

  describe('Visibilidade por Perfil em findAll e findOne', () => {
    it('Solicitante deve visualizar apenas agendas visíveis (isActive=true e isLocalSchedule=false) e ser bloqueado em findOne para agendas locais/inativas', async () => {
      const solicitorUser: any = {
        id: 'u-sol',
        name: 'Solicitante UBS',
        activeProfileName: 'Solicitante (UBS)',
        healthCenterId: 'ubs-1',
        permissions: ['schedules:read'],
      };

      mockDb.query.schedules = {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue({
          id: 'sch-local',
          executingHealthCenterId: 'policlinica-1',
          doctorId: 'doc-1',
          isActive: true,
          isLocalSchedule: true,
        }),
      };

      await service.findAll(solicitorUser);
      expect(mockDb.query.schedules.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.anything() }),
      );

      await expect(service.findOne('sch-local', solicitorUser)).rejects.toThrow(
        'Esta agenda não está visível para o perfil solicitante.',
      );
    });

    it('Médico deve visualizar apenas suas próprias escalas e ser bloqueado ao tentar abrir escala de outro médico', async () => {
      const doctorUser: any = {
        id: 'u-doc-1',
        name: 'Dr. Teste',
        activeProfileName: 'Médico',
        healthCenterId: 'policlinica-1',
        permissions: ['schedules:read'],
      };

      mockDb.query.doctors.findFirst.mockResolvedValue({ id: 'doc-1', userId: 'u-doc-1' });
      mockDb.query.schedules = {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue({
          id: 'sch-outro-medico',
          executingHealthCenterId: 'policlinica-1',
          doctorId: 'doc-2',
          isActive: true,
          isLocalSchedule: false,
        }),
      };

      await service.findAll(doctorUser);
      expect(mockDb.query.doctors.findFirst).toHaveBeenCalled();
      expect(mockDb.query.schedules.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.anything() }),
      );

      await expect(service.findOne('sch-outro-medico', doctorUser)).rejects.toThrow(
        'Você só tem permissão para visualizar suas próprias escalas.',
      );
    });

    it('Recepcionista deve visualizar apenas escalas da sua unidade e ser bloqueada em outra unidade', async () => {
      const receptionistUser: any = {
        id: 'u-rec-1',
        name: 'Recepcionista Unidade A',
        activeProfileName: 'Recepcionista',
        healthCenterId: 'unidade-a',
        permissions: ['schedules:read'],
      };

      mockDb.query.schedules = {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue({
          id: 'sch-unidade-b',
          executingHealthCenterId: 'unidade-b',
          doctorId: 'doc-1',
          isActive: true,
          isLocalSchedule: false,
        }),
      };

      await service.findAll(receptionistUser);
      expect(mockDb.query.schedules.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.anything() }),
      );

      await expect(service.findOne('sch-unidade-b', receptionistUser)).rejects.toThrow(
        'Acesso negado às agendas de outra unidade de saúde.',
      );
    });
  });

  describe('getDependencies - filtros adicionais (cbo, procedureId, doctorId sem unidade, PROCEDIMENTO)', () => {
    it('should filter by cbo and procedureId and classify PROCEDIMENTO correctly', async () => {
      mockDb.query.healthCenters.findMany.mockResolvedValue([
        { id: 'hc-1', name: 'POLICLÍNICA', cnes: '1111111', stExecutante: true },
        { id: 'hc-2', name: 'OUTRA', cnes: null, stExecutante: true },
      ]);
      mockDb.query.procedureGroups.findMany.mockResolvedValue([
        { id: 'grp-1', name: 'PEQUENAS CIRURGIAS', groupCode: '04', isActive: true, procedures: [] },
      ]);
      mockDb.query.procedures.findMany.mockResolvedValue([
        { id: 'proc-cardio', code: '0301010072', name: 'CONSULTA EM CARDIOLOGIA', procedureGroupId: null, isActive: true },
        { id: 'proc-cir', code: '0401010015', name: 'SUTURA SIMPLES', procedureGroupId: 'grp-1', isActive: true },
      ]);
      mockDb.query.doctors.findMany.mockResolvedValue([
        {
          id: 'doc-1',
          crm: '1234',
          crmState: 'PB',
          isActive: true,
          user: { id: 'u-1', name: 'Dr. Cardio', healthCenterId: 'hc-1', userHealthCenters: [{ healthCenterId: 'hc-2' }] },
          doctorSpecialties: [{ specialty: { id: 'spec-1', name: 'Médico cardiologista', cbo: '225120' } }],
          doctorProcedures: [],
          doctorProcedureGroups: [],
        },
      ]);
      mockDb.query.specialties.findMany.mockResolvedValue([
        { id: 'spec-1', name: 'Médico cardiologista', cbo: '225120', isActive: true },
        { id: 'spec-2', name: 'Médico dermatologista', cbo: '225135', isActive: true },
      ]);

      const resConsulta = await service.getDependencies({
        scheduleType: 'CONSULTA',
        cbo: '225120',
        procedureId: 'proc-cardio',
        doctorId: 'doc-1',
      });
      expect(resConsulta.healthCenters).toHaveLength(2);
      expect(resConsulta.doctors).toHaveLength(1);
      expect(resConsulta.procedures).toHaveLength(1);
      expect(resConsulta.cbos).toHaveLength(1);

      const resProc = await service.getDependencies({
        scheduleType: 'PROCEDIMENTO',
      });
      expect(resProc.procedures.map((p) => p.id)).toEqual(['proc-cir']);
      expect(resProc.procedureGroups.map((g) => g.id)).toEqual(['grp-1']);
    });

    it('should delegate checkConflicts to conflictService', async () => {
      mockDb.query.doctors.findFirst.mockResolvedValue({ id: 'doc-1' });
      mockDb.query.schedules.findMany.mockResolvedValue([]);

      const res = await service.checkConflicts({
        doctorId: 'doc-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        startTime: '08:00',
        endTime: '12:00',
        daysOfWeek: ['SEGUNDA'],
      });
      expect(res).toEqual({ hasBlockingConflict: false, hasWarning: false, conflicts: [] });
    });
  });

  describe('findAll and findOne - edge cases and slot counts', () => {
    const adminUser: any = {
      id: 'admin-1',
      name: 'Admin',
      activeProfileName: 'Administrador',
      permissions: ['admin:access'],
    };

    it('should return [] when coordinator has no healthCenterId or doctor has no doctor record', async () => {
      const coordNoUnit: any = {
        id: 'u-coord',
        activeProfileName: 'Coordenador de Unidade',
        healthCenterId: null,
        permissions: ['schedules:read'],
      };
      expect(await service.findAll(coordNoUnit)).toEqual([]);

      const docNoRecord: any = {
        id: 'u-doc',
        activeProfileName: 'Médico',
        permissions: ['schedules:read'],
      };
      mockDb.query.doctors.findFirst.mockResolvedValue(null);
      expect(await service.findAll(docNoRecord)).toEqual([]);
    });

    it('should return schedules with computed slot counts for admin with filters', async () => {
      mockDb.query.schedules.findMany.mockResolvedValue([
        { id: 'sch-1', executingHealthCenterId: 'hc-1' },
      ]);
      mockDb.select.mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ total: '10', booked: '3', available: '7' }]),
        }),
      });

      const res = await service.findAll(adminUser, {
        healthCenterId: 'hc-1',
        doctorId: 'doc-1',
        procedureId: 'proc-1',
        activeOnly: 'true',
      });

      expect(res).toHaveLength(1);
      expect(res[0]).toMatchObject({ totalSlots: 10, bookedSlots: 3, availableSlots: 7 });
    });

    it('should throw NotFoundException in findOne when schedule does not exist', async () => {
      mockDb.query.schedules.findFirst.mockResolvedValue(null);
      await expect(service.findOne('missing-id', adminUser)).rejects.toThrow(NotFoundException);
    });

    it('should return schedule in findOne for admin', async () => {
      mockDb.query.schedules.findFirst.mockResolvedValue({ id: 'sch-1', isActive: true });
      const res = await service.findOne('sch-1', adminUser);
      expect(res).toEqual({ id: 'sch-1', isActive: true });
    });
  });

  describe('create - validations and happy paths', () => {
    const adminUser: any = {
      id: 'admin-1',
      name: 'Admin',
      activeProfileName: 'Administrador',
      permissions: ['admin:access'],
    };

    const baseDto: any = {
      executingHealthCenterId: 'hc-1',
      doctorId: 'doc-1',
      cbo: '225120',
      procedureId: 'proc-1',
      startDate: '2026-12-07',
      endDate: '2026-12-14',
      startTime: '08:00',
      endTime: '12:00',
      daysOfWeek: ['SEGUNDA'],
      firstTimeQuantity: 2,
      firstTimeMinutes: 20,
      returnQuantity: 1,
      returnMinutes: 15,
      regulatorReservedQuantity: 0,
      regulatorReservedMinutes: 0,
      autoSlotSplit: true,
      isLocalSchedule: false,
    };

    const setupValidEligibility = () => {
      mockDb.query.healthCenters.findFirst.mockResolvedValue({
        id: 'hc-1',
        name: 'POLICLÍNICA',
        stExecutante: true,
      });
      mockDb.query.doctors.findFirst.mockResolvedValue({
        id: 'doc-1',
        crm: '1234',
        isActive: true,
        user: { id: 'u-1', name: 'Dr. Cardio', healthCenterId: 'hc-1', userHealthCenters: [] },
        doctorSpecialties: [{ specialty: { cbo: '225120', name: 'Médico cardiologista' } }],
        doctorProcedures: [],
        doctorProcedureGroups: [],
      });
      mockDb.query.healthCenterProcedures.findFirst.mockResolvedValue({ procedureId: 'proc-1', isOffered: true });
      mockDb.query.procedureSolicitorQuotas.findFirst.mockResolvedValue(null);
      mockDb.query.procedures.findFirst.mockResolvedValue({
        id: 'proc-1',
        name: 'CONSULTA EM CARDIOLOGIA',
        procedureGroupId: null,
      });
      mockDb.query.schedules.findMany.mockResolvedValue([]);
    };

    it('should validate missing unit and missing procedure/group', async () => {
      await expect(service.create({ ...baseDto, executingHealthCenterId: '' }, adminUser)).rejects.toThrow(
        'Unidade Executante não informada',
      );
      await expect(
        service.create({ ...baseDto, procedureId: undefined, procedureGroupId: undefined }, adminUser),
      ).rejects.toThrow('É obrigatório informar o procedimento ou grupo');
    });

    it('should validate health center, doctor, CBO, and procedure eligibility errors', async () => {
      // Health center not found
      mockDb.query.healthCenters.findFirst.mockResolvedValue(null);
      await expect(service.create(baseDto, adminUser)).rejects.toThrow('Unidade Executante informada não encontrada');

      // Health center not executante
      mockDb.query.healthCenters.findFirst.mockResolvedValue({ id: 'hc-1', name: 'UBS', stExecutante: false });
      await expect(service.create(baseDto, adminUser)).rejects.toThrow('não está configurada como estabelecimento executante');

      // Doctor inactive/not found
      mockDb.query.healthCenters.findFirst.mockResolvedValue({ id: 'hc-1', name: 'POLI', stExecutante: true });
      mockDb.query.doctors.findFirst.mockResolvedValue(null);
      await expect(service.create(baseDto, adminUser)).rejects.toThrow('Profissional selecionado não encontrado ou inativo');

      // CBO mismatch
      mockDb.query.doctors.findFirst.mockResolvedValue({
        id: 'doc-1',
        crm: '1234',
        isActive: true,
        user: { name: 'Dr. A', healthCenterId: 'hc-1', userHealthCenters: [] },
        doctorSpecialties: [{ specialty: { cbo: '225135', name: 'Dermatologista' } }],
      });
      await expect(service.create(baseDto, adminUser)).rejects.toThrow('não pertence às especialidades cadastradas');

      // Procedure not found
      setupValidEligibility();
      mockDb.query.procedures.findFirst.mockResolvedValue(null);
      await expect(service.create(baseDto, adminUser)).rejects.toThrow('Procedimento informado não encontrado');

      // Doctor not allowed for procedure (with group quota)
      setupValidEligibility();
      mockDb.query.healthCenterProcedures.findFirst.mockResolvedValue(null);
      mockDb.query.procedures.findFirst.mockResolvedValue({
        id: 'proc-dermato',
        name: 'CONSULTA EM DERMATOLOGIA',
        procedureGroupId: 'grp-1',
      });
      mockDb.query.healthCenterProcedureGroups.findFirst.mockResolvedValue({ procedureGroupId: 'grp-1', isOffered: true });
      mockDb.query.procedureGroupSolicitorQuotas.findFirst.mockResolvedValue(null);
      await expect(service.create(baseDto, adminUser)).rejects.toThrow('não possui autorização ou especialidade compatível');
    });

    it('should validate procedureGroupId eligibility errors (no quota and unauthorized doctor)', async () => {
      setupValidEligibility();
      mockDb.query.healthCenterProcedureGroups.findFirst.mockResolvedValue(null);
      mockDb.query.procedureGroupSolicitorQuotas.findFirst.mockResolvedValue(null);
      mockDb.query.procedures.findMany.mockResolvedValue([
        { id: 'p-1', name: 'CONSULTA EM DERMATOLOGIA', procedureGroupId: 'grp-1' },
      ]);
      mockDb.query.healthCenterProcedures.findFirst.mockResolvedValue(null);
      mockDb.query.procedureSolicitorQuotas.findFirst.mockResolvedValue(null);

      await expect(
        service.create({ ...baseDto, procedureId: undefined, procedureGroupId: 'grp-1' }, adminUser),
      ).rejects.toThrow('O grupo de procedimentos selecionado não possui cotas configuradas');

      // Has group quota, but doctor not allowed for any procedure in group
      mockDb.query.healthCenterProcedureGroups.findFirst.mockResolvedValue({ procedureGroupId: 'grp-1', isOffered: true });
      await expect(
        service.create({ ...baseDto, procedureId: undefined, procedureGroupId: 'grp-1' }, adminUser),
      ).rejects.toThrow('não possui autorização ou especialidade compatível para os procedimentos deste grupo');
    });

    it('should validate date range and time range in create', async () => {
      setupValidEligibility();
      await expect(
        service.create({ ...baseDto, startDate: '2026-12-20', endDate: '2026-12-10' }, adminUser),
      ).rejects.toThrow('não pode ser anterior à vigência inicial');

      await expect(
        service.create({ ...baseDto, startDate: '2026-01-01', endDate: '2026-12-31' }, adminUser),
      ).rejects.toThrow('não pode ultrapassar 6 meses');

      await expect(
        service.create({ ...baseDto, startTime: '12:00', endTime: '08:00' }, adminUser),
      ).rejects.toThrow('O horário final deve ser posterior ao horário inicial');
    });

    it('should create schedule and generate slots for procedureGroupId', async () => {
      setupValidEligibility();
      mockDb.query.healthCenterProcedureGroups.findFirst.mockResolvedValue({ procedureGroupId: 'grp-1', isOffered: true });
      mockDb.query.procedureGroupSolicitorQuotas.findFirst.mockResolvedValue(null);
      mockDb.query.procedures.findMany.mockResolvedValue([
        { id: 'p-1', name: 'CONSULTA EM CARDIOLOGIA', procedureGroupId: 'grp-1' },
      ]);
      mockDb.insert.mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) });
      jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'created-sch' } as any);

      const res = await service.create(
        { ...baseDto, procedureId: undefined, procedureGroupId: 'grp-1', notes: '  Obs  ' },
        adminUser,
      );

      expect(res).toEqual({ id: 'created-sch' });
      expect(mockDb.insert).toHaveBeenCalledTimes(2);
    });
  });

  describe('update - multi-day shift, startTime change, and non-transaction fallback', () => {
    const adminUser: any = {
      id: 'admin-1',
      activeProfileName: 'Administrador',
      permissions: ['admin:access'],
    };

    const existingSchedule: any = {
      id: 'sch-1',
      executingHealthCenterId: 'hc-1',
      scheduleType: 'CONSULTA',
      procedureId: 'proc-1',
      procedureGroupId: null,
      doctorId: 'doc-1',
      cbo: '225120',
      enabledProcedureIds: [],
      startDate: '2026-12-01',
      endDate: '2026-12-10',
      startTime: '08:00',
      endTime: '12:00',
      daysOfWeek: ['TERCA'],
      firstTimeQuantity: 2,
      firstTimeMinutes: 20,
      returnQuantity: 0,
      returnMinutes: 0,
      regulatorReservedQuantity: 0,
      regulatorReservedMinutes: 0,
      autoSlotSplit: true,
      isLocalSchedule: false,
      isActive: true,
      notes: null,
      blockedDates: [],
    };

    it('should shift multi-day slots with clamping and adjust time without transaction', async () => {
      jest.spyOn(service, 'findOne').mockResolvedValue(existingSchedule);
      jest.spyOn(service as any, 'validateScheduleEligibility').mockResolvedValue(undefined);
      jest.spyOn(service as any, 'validateAntiConflict').mockResolvedValue(undefined);

      const updatePayloads: any[] = [];
      mockDb.update.mockReturnValue({
        set: jest.fn().mockImplementation((payload: any) => {
          updatePayloads.push(payload);
          return { where: jest.fn().mockResolvedValue(undefined) };
        }),
      });
      mockDb.query.scheduleSlots.findMany.mockResolvedValue([
        { id: 'slot-in-range', date: '2026-12-05', time: '08:00', status: 'DISPONIVEL', regulationRequestId: null },
        { id: 'slot-clamp-high', date: '2026-12-10', time: '08:20', status: 'DISPONIVEL', regulationRequestId: null },
        { id: 'slot-clamp-low', date: '2026-11-20', time: '08:40', status: 'DISPONIVEL', regulationRequestId: null },
      ]);

      const res = await service.update(
        'sch-1',
        { startDate: '2026-12-03', endDate: '2026-12-08', startTime: '09:00', endTime: '13:00' } as any,
        adminUser,
      );

      expect(res.rescheduledAppointmentsCount).toBe(0);
      expect(updatePayloads).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ date: '2026-12-07', time: '09:00' }),
          expect.objectContaining({ date: '2026-12-08', time: '09:20' }),
          expect.objectContaining({ date: '2026-12-03', time: '09:40' }),
        ]),
      );
    });
  });

  describe('toggleActive, toggleBlockDate, and delete', () => {
    const adminUser: any = {
      id: 'admin-1',
      activeProfileName: 'Administrador',
      permissions: ['admin:access'],
    };

    it('toggleActive should flip isActive and update DB', async () => {
      jest.spyOn(service, 'findOne').mockResolvedValue({ id: 'sch-1', isActive: true } as any);
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
      });

      const res = await service.toggleActive('sch-1', adminUser);
      expect(res).toEqual({ id: 'sch-1', isActive: false });
      expect(mockDb.update).toHaveBeenCalled();
    });

    it('toggleBlockDate should block an unblocked date and unblock a blocked date', async () => {
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
      });

      jest.spyOn(service, 'findOne').mockResolvedValueOnce({ id: 'sch-1', blockedDates: [] } as any);
      const blocked = await service.toggleBlockDate('sch-1', '2026-12-25', adminUser);
      expect(blocked).toEqual({ id: 'sch-1', blockedDates: ['2026-12-25'], isBlocked: true });

      jest.spyOn(service, 'findOne').mockResolvedValueOnce({ id: 'sch-1', blockedDates: ['2026-12-25'] } as any);
      const unblocked = await service.toggleBlockDate('sch-1', '2026-12-25', adminUser);
      expect(unblocked).toEqual({ id: 'sch-1', blockedDates: [], isBlocked: false });
    });

    it('delete should revert booked requests, record history, and delete schedule', async () => {
      jest.spyOn(service, 'findOne').mockResolvedValue({
        id: 'sch-1',
        doctor: { user: { name: 'Dr. House' } },
        executingHealthCenter: { name: 'POLICLÍNICA' },
      } as any);
      mockDb.query.scheduleSlots.findMany.mockResolvedValue([
        { id: 'slot-1', date: '2026-12-10', time: '08:00', regulationRequestId: 'req-1' },
      ]);
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
      });
      mockDb.insert.mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) });
      mockDb.delete.mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) });

      const res = await service.delete('sch-1', adminUser);

      expect(res.success).toBe(true);
      expect(res.revertedRequestsCount).toBe(1);
      expect(mockDb.update).toHaveBeenCalledTimes(1);
      expect(mockDb.insert).toHaveBeenCalledTimes(1);
      expect(mockDb.delete).toHaveBeenCalledTimes(1);
    });
  });

  describe('getAvailableSlots', () => {
    const adminUser: any = {
      id: 'admin-1',
      activeProfileName: 'Administrador',
      permissions: ['admin:access'],
    };

    it('should return [] when neither procedureId nor procedureGroupId is provided', async () => {
      expect(await service.getAvailableSlots(adminUser)).toEqual([]);
    });

    it('should return [] when no matching active schedules exist', async () => {
      mockDb.query.procedures.findFirst.mockResolvedValue({ id: 'proc-1', name: 'USG', procedureGroupId: 'grp-1' });
      mockDb.query.schedules.findMany.mockResolvedValue([]);

      expect(await service.getAvailableSlots(adminUser, 'proc-1')).toEqual([]);
    });

    it('should return enriched slots with isProcedureDisabled flag and apply role filters', async () => {
      const coordUser: any = {
        id: 'coord-1',
        activeProfileName: 'Coordenador de Unidade',
        healthCenterId: 'hc-1',
        permissions: ['schedules:book'],
      };

      mockDb.query.procedures.findFirst.mockResolvedValue({
        id: 'proc-disabled',
        name: 'USG MAMAS',
        procedureGroupId: 'grp-1',
      });
      mockDb.query.schedules.findMany.mockResolvedValue([{ id: 'sch-1' }]);
      mockDb.query.scheduleSlots.findMany.mockResolvedValue([
        {
          id: 'slot-1',
          date: '2026-12-20',
          time: '08:00',
          schedule: {
            id: 'sch-1',
            procedureGroupId: 'grp-1',
            enabledProcedureIds: ['proc-other'],
          },
        },
        {
          id: 'slot-2',
          date: '2026-12-20',
          time: '08:20',
          schedule: {
            id: 'sch-2',
            procedureGroupId: null,
            enabledProcedureIds: [],
          },
        },
      ]);

      const slots = await service.getAvailableSlots(coordUser, 'proc-disabled', {
        executingHealthCenterId: 'hc-1',
        date: '2026-12-20',
      });

      expect(slots).toHaveLength(2);
      expect(slots[0].isProcedureDisabled).toBe(true);
      expect(slots[0].disabledReason).toContain('USG MAMAS');
      expect(slots[1].isProcedureDisabled).toBe(false);
      expect(slots[1].disabledReason).toBeNull();
    });
  });

  describe('bookSlot', () => {
    const adminUser: any = {
      id: 'admin-1',
      activeProfileName: 'Administrador',
      permissions: ['admin:access'],
    };

    const availableSlot = {
      id: 'slot-1',
      status: 'DISPONIVEL',
      date: '2026-12-20',
      time: '08:00',
      schedule: {
        executingHealthCenterId: 'hc-1',
        executingHealthCenter: { name: 'POLICLÍNICA' },
        procedureGroupId: 'grp-1',
        enabledProcedureIds: ['proc-1'],
        doctor: { user: { name: 'Dr. Cardio' } },
      },
    };

    it('should throw NotFoundException when slot does not exist', async () => {
      mockDb.query.scheduleSlots.findFirst.mockResolvedValue(null);
      await expect(
        service.bookSlot({ slotId: 'missing', regulationRequestId: 'req-1' }, adminUser),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when slot is not DISPONIVEL', async () => {
      mockDb.query.scheduleSlots.findFirst.mockResolvedValue({ ...availableSlot, status: 'AGENDADO' });
      await expect(
        service.bookSlot({ slotId: 'slot-1', regulationRequestId: 'req-1' }, adminUser),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw NotFoundException when regulation request does not exist', async () => {
      mockDb.query.scheduleSlots.findFirst.mockResolvedValue(availableSlot);
      mockDb.query.regulationRequests.findFirst.mockResolvedValue(null);
      await expect(
        service.bookSlot({ slotId: 'slot-1', regulationRequestId: 'missing-req' }, adminUser),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when requested procedure is disabled in schedule', async () => {
      mockDb.query.scheduleSlots.findFirst.mockResolvedValue(availableSlot);
      mockDb.query.regulationRequests.findFirst.mockResolvedValue({
        id: 'req-1',
        procedureId: 'proc-disabled',
        status: 'PENDENTE_REGULACAO',
      });
      await expect(
        service.bookSlot({ slotId: 'slot-1', regulationRequestId: 'req-1' }, adminUser),
      ).rejects.toThrow('foi desabilitado na configuração desta escala');
    });

    it('should throw ForbiddenException when coordinator books slot from another unit', async () => {
      const coordUser: any = {
        id: 'coord-1',
        activeProfileName: 'Coordenador de Unidade',
        healthCenterId: 'hc-other',
        permissions: ['schedules:book'],
      };
      mockDb.query.scheduleSlots.findFirst.mockResolvedValue(availableSlot);
      mockDb.query.regulationRequests.findFirst.mockResolvedValue({
        id: 'req-1',
        procedureId: 'proc-1',
        status: 'PENDENTE_REGULACAO',
      });

      await expect(
        service.bookSlot({ slotId: 'slot-1', regulationRequestId: 'req-1' }, coordUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should book slot, update request, insert history, and return confirmation details', async () => {
      mockDb.query.scheduleSlots.findFirst.mockResolvedValue(availableSlot);
      mockDb.query.regulationRequests.findFirst.mockResolvedValue({
        id: 'req-1',
        protocolNumber: 'PROT-2026-001',
        patientId: 'pat-1',
        procedureId: 'proc-1',
        status: 'PENDENTE_REGULACAO',
        confirmationToken: null,
        patient: { name: 'Maria Silva' },
      });
      mockDb.update.mockReturnValue({
        set: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
      });
      mockDb.insert.mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) });

      const res = await service.bookSlot({ slotId: 'slot-1', regulationRequestId: 'req-1' }, adminUser);

      expect(res).toMatchObject({
        success: true,
        protocolNumber: 'PROT-2026-001',
        scheduledDate: '2026-12-20',
        scheduledTime: '08:00',
        executingHealthCenter: 'POLICLÍNICA',
        doctor: 'Dr. Cardio',
        patient: 'Maria Silva',
      });
      expect(res.confirmationToken).toHaveLength(8);
      expect(mockDb.update).toHaveBeenCalledTimes(2);
      expect(mockDb.insert).toHaveBeenCalledTimes(1);
    });
  });
});
