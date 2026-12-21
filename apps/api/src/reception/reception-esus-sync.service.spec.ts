import { Test, TestingModule } from '@nestjs/testing';
import { ReceptionEsusSyncService } from './reception-esus-sync.service';
import { DoctorsService } from '../doctors/doctors.service';
import { HealthCentersService } from '../health-centers/health-centers.service';

describe('ReceptionEsusSyncService', () => {
  let service: ReceptionEsusSyncService;
  let mockDb: any;
  let mockDoctorsService: any;
  let mockHealthCentersService: any;

  const makeLimitChain = (result: any[]) => ({
    from: jest.fn().mockReturnValue({
      where: jest.fn().mockReturnValue({
        limit: jest.fn().mockResolvedValue(result),
      }),
      limit: jest.fn().mockResolvedValue(result),
    }),
  });

  const makeWhereChain = (result: any[]) => ({
    from: jest.fn().mockReturnValue({
      where: jest.fn().mockResolvedValue(result),
    }),
  });

  beforeEach(async () => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    mockDb = {
      select: jest.fn(),
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockResolvedValue(undefined),
      }),
      update: jest.fn().mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(undefined),
        }),
      }),
      query: {
        doctors: { findFirst: jest.fn() },
        schedules: { findMany: jest.fn() },
        scheduleSlots: { findFirst: jest.fn(), findMany: jest.fn() },
      },
    };

    mockDoctorsService = {
      updateDoctorCpfAndCredentialsByCns: jest.fn().mockResolvedValue(undefined),
      create: jest.fn().mockResolvedValue({ id: 'new-doc-1' }),
    };

    mockHealthCentersService = {
      searchProfessionals: jest.fn().mockResolvedValue([]),
      searchCnes: jest.fn().mockResolvedValue({ estabelecimentos: [] }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReceptionEsusSyncService,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
        { provide: DoctorsService, useValue: mockDoctorsService },
        { provide: HealthCentersService, useValue: mockHealthCentersService },
      ],
    }).compile();

    service = module.get<ReceptionEsusSyncService>(ReceptionEsusSyncService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('ensureCompatibleScheduleFromEsus', () => {
    it('should return null when esusData is missing, SINPEP, or date is empty', async () => {
      expect(
        await service.ensureCompatibleScheduleFromEsus({
          patientId: 'p1',
          specialtyName: 'CARDIO',
          date: '2026-12-01',
          esusData: null,
        }),
      ).toBeNull();

      expect(
        await service.ensureCompatibleScheduleFromEsus({
          patientId: 'p1',
          specialtyName: 'CARDIO',
          date: '2026-12-01',
          esusData: { source: 'SINPEP' },
        }),
      ).toBeNull();

      expect(
        await service.ensureCompatibleScheduleFromEsus({
          patientId: 'p1',
          specialtyName: 'CARDIO',
          date: '',
          esusData: { source: 'ESUS' },
        }),
      ).toBeNull();
    });

    it('should return null when health center is not found by CNES or name', async () => {
      mockDb.select
        .mockReturnValueOnce(makeLimitChain([]))
        .mockReturnValueOnce(makeLimitChain([]));

      const res = await service.ensureCompatibleScheduleFromEsus({
        patientId: 'p1',
        specialtyName: 'CARDIO',
        date: '2026-12-01',
        esusData: {
          coCnesEstabelecimentoExecutante: '1234567',
          noEstabelecimentoExecutante: 'UNIDADE INEXISTENTE',
        },
      });

      expect(res).toBeNull();
    });

    it('should resolve health center by name fallback and return null if doctor has no CPF/CNS or not found', async () => {
      mockDb.select
        .mockReturnValueOnce(makeLimitChain([]))
        .mockReturnValueOnce(makeLimitChain([{ id: 'hc-1', cnes: '1234567', name: 'UBS A' }]));

      const resNoDoc = await service.ensureCompatibleScheduleFromEsus({
        patientId: 'p1',
        specialtyName: 'CARDIO',
        date: '2026-12-01',
        esusData: {
          coCnesEstabelecimentoExecutante: '1234567',
          noEstabelecimentoExecutante: 'UBS A',
        },
      });
      expect(resNoDoc).toBeNull();

      mockDb.select.mockReturnValueOnce(makeLimitChain([{ id: 'hc-1', cnes: '1234567', name: 'UBS A' }]));
      mockDb.query.doctors.findFirst.mockResolvedValueOnce(null);

      const resDocNotFound = await service.ensureCompatibleScheduleFromEsus({
        patientId: 'p1',
        specialtyName: 'CARDIO',
        date: '2026-12-01',
        esusData: {
          coCnesEstabelecimentoExecutante: '1234567',
          nuCpfProfissionalExecutante: '11122233344',
          nuCnsProfissionalExecutante: '700000000000001',
        },
      });
      expect(resDocNotFound).toBeNull();
    });

    it('should classify EXAME and create new schedule with fallback when getEsusScheduleFn throws', async () => {
      const inserted: any[] = [];
      mockDb.insert.mockReturnValue({
        values: jest.fn().mockImplementation((v: any) => {
          inserted.push(v);
          return Promise.resolve(undefined);
        }),
      });
      mockDb.select
        .mockReturnValueOnce(makeLimitChain([{ id: 'hc-1', cnes: '2606712' }]))
        .mockReturnValueOnce(makeLimitChain([{ id: 'proc-usg', code: '0205020046', name: 'ULTRASSONOGRAFIA', procedureGroupId: 'grp-1' }]));
      mockDb.query.doctors.findFirst.mockResolvedValueOnce({
        id: 'doc-1',
        userId: 'u-1',
        doctorSpecialties: [],
      });
      mockDb.query.schedules.findMany.mockResolvedValueOnce([]);

      const res = await service.ensureCompatibleScheduleFromEsus({
        patientId: 'pat-1',
        specialtyName: 'ULTRASSONOGRAFIA',
        date: '2026-12-06', // Sunday
        esusData: {
          coCnesEstabelecimentoExecutante: '2606712',
          nuCpfProfissionalExecutante: '111.222.333-44',
          noProcedimentoInterno: 'ULTRASSONOGRAFIA ABDOMINAL',
          hrMarcacao: 'invalid-time',
          coSolicitacao: 'SOL-1',
        },
        getEsusScheduleFn: jest.fn().mockRejectedValueOnce(new Error('network error')),
      });

      expect(res).toEqual(expect.objectContaining({ created: true, slotsCount: 1 }));
      expect(inserted[0]).toMatchObject({
        scheduleType: 'EXAME',
        cbo: '225125',
        startTime: '07:00',
        daysOfWeek: ['DOMINGO'],
      });
    });

    it('should classify PROCEDIMENTO when code does not start with 02 or 03 and insert new slot on existing schedule without unlinked slots', async () => {
      mockDb.select
        .mockReturnValueOnce(makeLimitChain([{ id: 'hc-1', cnes: '2606712' }]))
        .mockReturnValueOnce(makeLimitChain([{ id: 'proc-cir', code: '0401010015', name: 'PEQUENA CIRURGIA' }]));
      mockDb.query.doctors.findFirst.mockResolvedValueOnce({
        id: 'doc-1',
        userId: 'u-1',
        doctorSpecialties: [{ specialty: { cbo: '225225' } }],
      });
      mockDb.query.schedules.findMany.mockResolvedValueOnce([
        { id: 'sch-1', procedureId: 'proc-cir', firstTimeQuantity: 2 },
      ]);
      mockDb.query.scheduleSlots.findFirst.mockResolvedValueOnce(null);
      mockDb.query.scheduleSlots.findMany.mockResolvedValueOnce([
        { id: 's-1', time: '08:00', patientId: 'other-pat' },
      ]);

      const res = await service.ensureCompatibleScheduleFromEsus({
        patientId: 'pat-new',
        specialtyName: 'PEQUENA CIRURGIA',
        date: '2026-12-02',
        esusData: {
          coCnesEstabelecimentoExecutante: '2606712',
          nuCnsProfissionalExecutante: '700000000000001',
          noProcedimentoInterno: 'PEQUENA CIRURGIA',
          hrMarcacao: '09:30',
        },
      });

      expect(res).toEqual({ scheduleId: 'sch-1', created: false, slotsCount: 1 });
      expect(mockDb.insert).toHaveBeenCalledTimes(1);
      expect(mockDb.update).toHaveBeenCalledTimes(1);
    });

    it('should do nothing when patient already has a slot in compatible existing schedule (matched by cbo + scheduleType)', async () => {
      mockDb.select
        .mockReturnValueOnce(makeLimitChain([{ id: 'hc-1', cnes: '2606712' }]))
        .mockReturnValueOnce(makeLimitChain([])); // procedure not found
      mockDb.query.doctors.findFirst.mockResolvedValueOnce({
        id: 'doc-1',
        userId: 'u-1',
        doctorSpecialties: [{ specialty: { cbo: '225120' } }],
      });
      mockDb.query.schedules.findMany.mockResolvedValueOnce([
        { id: 'sch-cbo', procedureId: null, cbo: '225120', scheduleType: 'CONSULTA' },
      ]);
      mockDb.query.scheduleSlots.findFirst.mockResolvedValueOnce({ id: 'existing-slot' });

      const res = await service.ensureCompatibleScheduleFromEsus({
        patientId: 'pat-1',
        specialtyName: 'CARDIOLOGIA',
        date: '2026-12-02',
        esusData: {
          coCnesEstabelecimentoExecutante: '2606712',
          nuCpfProfissionalExecutante: '11122233344',
          noProcedimentoInterno: 'CONSULTA CARDIOLOGIA',
        },
      });

      expect(res).toEqual({ scheduleId: 'sch-cbo', created: false, slotsCount: 0 });
      expect(mockDb.insert).not.toHaveBeenCalled();
      expect(mockDb.update).not.toHaveBeenCalled();
    });

    it('should filter out SINPEP and mismatched doctor appointments from getEsusScheduleFn batch', async () => {
      mockDb.select
        .mockReturnValueOnce(makeLimitChain([{ id: 'hc-1', cnes: '2606712' }]))
        .mockReturnValueOnce(makeLimitChain([]));
      mockDb.query.doctors.findFirst.mockResolvedValueOnce({
        id: 'doc-1',
        userId: 'u-1',
        doctorSpecialties: [],
      });
      mockDb.query.schedules.findMany.mockResolvedValueOnce([]);

      const getEsusScheduleFn = jest.fn().mockResolvedValueOnce({
        'CONSULTA EM CARDIOLOGIA': [
          { source: 'SINPEP', coSolicitacao: 'S1', hrMarcacao: '08:00' },
          { source: 'ESUS', coSolicitacao: 'E-OTHER-CPF', hrMarcacao: '08:10', nuCpfProfissionalExecutante: '99999999999' },
          { source: 'ESUS', coSolicitacao: 'E-OTHER-CNS', hrMarcacao: '08:20', nuCnsProfissionalExecutante: '799999999999999' },
          { source: 'ESUS', coSolicitacao: 'E-MATCH', hrMarcacao: '08:30', nuCpfProfissionalExecutante: '11122233344', nuCnsProfissionalExecutante: '700000000000001', patientId: 'pat-2' },
        ],
      });

      const res = await service.ensureCompatibleScheduleFromEsus({
        patientId: 'pat-1',
        specialtyName: 'CONSULTA EM CARDIOLOGIA',
        date: '2026-12-02',
        esusData: {
          coCnesEstabelecimentoExecutante: '2606712',
          nuCpfProfissionalExecutante: '11122233344',
          nuCnsProfissionalExecutante: '700000000000001',
          noProcedimentoInterno: 'CONSULTA EM CARDIOLOGIA',
          coSolicitacao: 'E-CURRENT',
          hrMarcacao: '09:00',
        },
        getEsusScheduleFn,
      });

      expect(res).toEqual(expect.objectContaining({ created: true, slotsCount: 2 }));
    });
  });

  describe('autoRegisterDoctor', () => {
    it('should return early when esusData is null or has no executante CPF', async () => {
      await service.autoRegisterDoctor(null);
      expect(mockDoctorsService.updateDoctorCpfAndCredentialsByCns).not.toHaveBeenCalled();

      mockDoctorsService.updateDoctorCpfAndCredentialsByCns.mockRejectedValueOnce(new Error('ignore'));
      await service.autoRegisterDoctor({
        nuCnsProfissionalSolicitante: '7001',
        nuCpfProfissionalSolicitante: '11122233344',
      });
      expect(mockDoctorsService.updateDoctorCpfAndCredentialsByCns).toHaveBeenCalledTimes(1);
      expect(mockDb.select).not.toHaveBeenCalled();
    });

    it('should skip creation when doctor already exists in DB', async () => {
      mockDb.select.mockReturnValueOnce(makeWhereChain([{ id: 'doc-existing' }]));

      await service.autoRegisterDoctor({
        nuCnsProfissionalExecutante: '7002',
        nuCpfProfissionalExecutante: '111.222.333-44',
      });

      expect(mockDoctorsService.updateDoctorCpfAndCredentialsByCns).toHaveBeenCalledWith('7002', '111.222.333-44');
      expect(mockDoctorsService.create).not.toHaveBeenCalled();
    });

    it('should create doctor using CNES professional CBO, exact procedure, and CNES health center', async () => {
      mockDb.select
        // existingDocs -> empty
        .mockReturnValueOnce(makeWhereChain([]))
        // specialties by CNES CBO -> found
        .mockReturnValueOnce(makeWhereChain([{ id: 'spec-cnes' }]))
        // procedures exact match -> found
        .mockReturnValueOnce(makeLimitChain([{ id: 'proc-1', name: 'CONSULTA EM CARDIOLOGIA' }]));

      mockHealthCentersService.searchProfessionals.mockResolvedValueOnce({
        data: [
          {
            unidades: [{ codigo: '2606712', cbo: { codigo: '225120', nome: 'CARDIOLOGISTA' } }],
          },
        ],
      });
      mockHealthCentersService.searchCnes.mockResolvedValueOnce({
        estabelecimentos: [{ coCnes: '2606712', noFantasia: 'POLICLINICA' }],
      });

      await service.autoRegisterDoctor({
        nuCpfProfissionalExecutante: '11122233344',
        nuCnsProfissionalExecutante: '700000000000001',
        noProfissionalExecutante: 'DR CARDIO',
        coCnesEstabelecimentoExecutante: '2606712',
        noProcedimentoInterno: 'CONSULTA EM CARDIOLOGIA',
        coModulo: 4,
      });

      expect(mockDoctorsService.create).toHaveBeenCalledWith({
        name: 'DR CARDIO',
        cpf: '111.222.333-44',
        cns: '700000000000001',
        attendanceType: 'AMBULATORIAL',
        specialties: ['spec-cnes'],
        procedures: ['proc-1'],
        healthCenter: { coCnes: '2606712', noFantasia: 'POLICLINICA' },
      });
    });

    it.each([
      'CONSULTA EM CARDIOLOGIA',
      'CONSULTA EM ORTOPEDIA',
      'CONSULTA EM PEDIATRIA',
      'CONSULTA EM PSIQUIATRIA',
      'CONSULTA EM DERMATOLOGIA',
      'CONSULTA EM GINECOLOGIA',
      'CONSULTA EM UROLOGIA',
      'CONSULTA EM OFTALMOLOGIA',
      'CONSULTA EM OTORRINOLARINGOLOGIA',
      'CONSULTA EM ENDOCRINOLOGIA',
      'CONSULTA EM NEUROCIRURGIA',
      'CONSULTA EM NEUROLOGIA',
      'CONSULTA EM GASTROENTEROLOGIA',
      'CONSULTA EM REUMATOLOGIA',
      'CONSULTA EM ANGIOLOGIA',
      'CONSULTA EM INFECTOLOGIA',
      'CONSULTA EM PNEUMOLOGIA',
      'CONSULTA EM NEFROLOGIA',
      'CONSULTA EM GERIATRIA',
      'CONSULTA EM HEMATOLOGIA',
      'CONSULTA EM MASTOLOGIA',
      'CONSULTA EM COLOPROCTOLOGIA',
      'CONSULTA EM ALERGOLOGIA',
      'CONSULTA EM ONCOLOGIA',
      'CIRURGIA GERAL',
      'ENDOSCOPIA DIGESTIVA',
      'ULTRASSONOGRAFIA',
      'CITOPATOLOGIA',
      'BIOPSIA',
      'MEDICO DE FAMILIA',
      'MEDICO GENERALISTA',
      'CONSULTA CLINICA',
    ])('should resolve specialty CBO from procedure keyword: %s', async (procName) => {
      mockDb.select
        .mockReturnValueOnce(makeWhereChain([])) // existingDocs
        .mockReturnValueOnce(makeLimitChain([{ id: 'spec-kw' }])) // targetCbo lookup
        .mockReturnValueOnce(makeLimitChain([])); // procedure exact

      // procedure contains + stripped term
      mockDb.select
        .mockReturnValueOnce(makeLimitChain([]))
        .mockReturnValueOnce(makeLimitChain([{ id: 'proc-term', name: procName }]));

      mockHealthCentersService.searchProfessionals.mockResolvedValueOnce([]);
      mockHealthCentersService.searchCnes.mockRejectedValueOnce(new Error('cnes down'));

      await service.autoRegisterDoctor({
        nuCpfProfissionalExecutante: '11122233344',
        noProfissionalExecutante: 'DR TESTE',
        coCnesEstabelecimentoExecutante: '2606712',
        noEstabelecimentoExecutante: 'POLICLINICA',
        noProcedimentoInterno: procName,
      });

      expect(mockDoctorsService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          specialties: ['spec-kw'],
          attendanceType: 'AMBOS',
          healthCenter: { coCnes: '2606712', noFantasia: 'POLICLINICA' },
        }),
      );
    });

    it('should fallback to procName search, clinic specialty, first specialty, and abort if still none', async () => {
      // Fallback to first specialty in DB
      mockDb.select
        .mockReturnValueOnce(makeWhereChain([])) // existingDocs
        .mockReturnValueOnce(makeWhereChain([])) // procName ilike
        .mockReturnValueOnce(makeLimitChain([])) // clinic fallback
        .mockReturnValueOnce(makeLimitChain([{ id: 'first-spec' }])) // first specialty
        .mockReturnValueOnce(makeLimitChain([])) // proc exact
        .mockReturnValueOnce(makeLimitChain([{ id: 'proc-contains', name: 'X' }])); // proc contains

      mockHealthCentersService.searchProfessionals.mockResolvedValueOnce([]);

      await service.autoRegisterDoctor({
        nuCpfProfissionalExecutante: '11122233344',
        noProfissionalExecutante: 'DR FALLBACK',
        noProcedimentoInterno: 'ESPECIALIDADE DESCONHECIDA',
      });

      expect(mockDoctorsService.create).toHaveBeenCalledWith(
        expect.objectContaining({
          specialties: ['first-spec'],
          procedures: ['proc-contains'],
          healthCenter: null,
        }),
      );

      mockDoctorsService.create.mockClear();

      // Abort when no specialty at all
      mockDb.select
        .mockReturnValueOnce(makeWhereChain([])) // existingDocs
        .mockReturnValueOnce(makeLimitChain([])) // clinic fallback
        .mockReturnValueOnce(makeLimitChain([])); // first specialty empty

      await service.autoRegisterDoctor({
        nuCpfProfissionalExecutante: '11122233344',
        noProfissionalExecutante: 'DR SEM SPEC',
      });

      expect(mockDoctorsService.create).not.toHaveBeenCalled();
    });

    it('should catch and log unexpected errors during autoRegisterDoctor', async () => {
      mockDb.select.mockReturnValueOnce(makeWhereChain([]));
      mockHealthCentersService.searchProfessionals.mockRejectedValueOnce(new Error('unexpected failure'));

      await expect(
        service.autoRegisterDoctor({
          nuCpfProfissionalExecutante: '11122233344',
          noProfissionalExecutante: 'DR ERR',
        }),
      ).resolves.toBeUndefined();
    });
  });
});
