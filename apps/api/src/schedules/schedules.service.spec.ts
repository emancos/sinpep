import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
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
      scheduleSlots: { findMany: jest.fn() },
    },
    select: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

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
});
