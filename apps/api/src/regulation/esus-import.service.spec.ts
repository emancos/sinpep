import { Test, TestingModule } from '@nestjs/testing';
import { EsusImportService } from './esus-import.service';
import { IntegraSusService } from '../integra-sus/integra-sus.service';

describe('EsusImportService - Specialty and Doctor Import', () => {
  let service: EsusImportService;
  let integraSusService: jest.Mocked<Partial<IntegraSusService>>;

  const mockDb = {
    query: {
      healthCenters: { findFirst: jest.fn(), findMany: jest.fn() },
      esusImportJobs: { findMany: jest.fn() },
    },
    select: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    transaction: jest.fn(),
  };

  beforeEach(async () => {
    integraSusService = {
      findProfessionalInCnes: jest.fn(),
      getProfessionalByCns: jest.fn(),
      getProfessionalByCpf: jest.fn(),
      searchProfessionals: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        EsusImportService,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
        { provide: IntegraSusService, useValue: integraSusService },
      ],
    }).compile();

    service = module.get<EsusImportService>(EsusImportService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('resolveSpecialtyId', () => {
    it('should resolve specialty by CBO code directly', async () => {
      const mockTx = {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([{ id: 'spec-cardio-id' }]),
            }),
          }),
        }),
      };

      const result = await service.resolveSpecialtyId(mockTx, 'CONSULTA MEDICA', '225120');
      expect(result).toBe('spec-cardio-id');
    });

    it('should resolve specialty by procedure name for Ortopedia (CBO 225270)', async () => {
      const mockTx = {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([{ id: 'spec-orto-id' }]),
            }),
          }),
        }),
      };

      const result = await service.resolveSpecialtyId(mockTx, 'CONSULTA EM ORTOPEDIA E TRAUMATOLOGIA');
      expect(result).toBe('spec-orto-id');
    });

    it('should resolve specialty by procedure name for Radiologia/Ultrassom (CBO 225320)', async () => {
      const mockTx = {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([{ id: 'spec-usg-id' }]),
            }),
          }),
        }),
      };

      const result = await service.resolveSpecialtyId(mockTx, 'ULTRASSONOGRAFIA DE MAMAS (BILATERAL)');
      expect(result).toBe('spec-usg-id');
    });
  });

  describe('resolveDoctorCnesInfo', () => {
    it('should prioritize executing unit (Policlinica 2606712) and return its specialty CBO', async () => {
      (integraSusService.findProfessionalInCnes as jest.Mock).mockResolvedValue({
        cns: '700000000000002',
        nome: 'DRA. MEDICA MODELO TESTE',
        unidades: [
          {
            codigo: '2606720',
            nome: 'PSF SEVERINO PEDRO DE SOUZA',
            cbo: { codigo: '225142', nome: 'MEDICO DA ESTRATEGIA DE SAUDE DA FAMILIA' },
          },
          {
            codigo: '2606712',
            nome: 'POLICLINICA ROBERVAL MEDEIROS DE ARAUJO',
            cbo: { codigo: '225250', nome: 'MEDICO GINECOLOGISTA E OBSTETRA' },
          },
        ],
      });

      const mockTx = {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockImplementation(() => {
                return Promise.resolve([{ id: 'spec-gineco-id' }]);
              }),
            }),
          }),
        }),
      };

      const healthCenterCache = new Map<string, string>([
        ['2606712', 'policlinica-hc-id'],
        ['2606720', 'psf-hc-id'],
      ]);
      const specialtyCache = new Map<string, string>();
      const cnesDoctorCache = new Map<string, { healthCenterId?: string; specialtyIds: string[] }>();

      const result = await service.resolveDoctorCnesInfo(
        mockTx,
        {
          name: 'DRA. MEDICA MODELO TESTE',
          cns: '700000000000002',
          targetCnes: '2606712',
          defaultHealthCenterId: 'default-hc-id',
        },
        cnesDoctorCache,
        healthCenterCache,
        specialtyCache,
      );

      expect(result.healthCenterId).toBe('policlinica-hc-id');
      expect(result.specialtyIds).toEqual(['spec-gineco-id']);
    });
  });

  describe('autoRegisterDoctorInBatch', () => {
    it('should auto-register a new doctor with specialty and health center relations', async () => {
      const insertedUsers: any[] = [];
      const insertedDoctors: any[] = [];
      const insertedSpecialties: any[] = [];
      const deletedDoctorSpecialties: any[] = [];

      const mockTx = {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([]), // Nenhum médico existente
            }),
          }),
        }),
        insert: jest.fn((table: any) => ({
          values: jest.fn((val: any) => {
            if (val.email) insertedUsers.push(val);
            if (val.crmState) insertedDoctors.push(val);
            if (val.specialtyId) insertedSpecialties.push(val);
            return Promise.resolve([val]);
          }),
        })),
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]),
          }),
        }),
        delete: jest.fn().mockReturnValue({
          where: jest.fn((cond: any) => {
            deletedDoctorSpecialties.push(cond);
            return Promise.resolve([]);
          }),
        }),
      };

      const doctorCache = new Map<string, string>();
      const doctorId = await service.autoRegisterDoctorInBatch(
        mockTx,
        {
          name: 'DR. CARLOS SILVA',
          cpf: '12345678901',
          cns: '700000000000001',
          crm: '12345',
          healthCenterId: 'center-1',
          procedureId: 'proc-1',
          specialtyId: 'spec-cardio',
          nowTz: new Date().toISOString(),
          isExecutingDoctor: true,
        },
        'profile-medico-id',
        doctorCache,
      );

      expect(doctorId).toBeDefined();
      expect(insertedUsers.length).toBe(1);
      expect(insertedUsers[0].name).toBe('DR. CARLOS SILVA');
      expect(insertedDoctors.length).toBe(1);
      expect(insertedDoctors[0].crm).toBe('12345');
      expect(insertedSpecialties.length).toBe(1);
      expect(insertedSpecialties[0].specialtyId).toBe('spec-cardio');
      expect(deletedDoctorSpecialties.length).toBe(1);
    });
  });

  describe('getClientCredentials', () => {
    const originalEsusSecret = process.env.ESUS_API_SECRET;
    const originalEsusUrl = process.env.ESUS_API_URL;

    afterEach(() => {
      process.env.ESUS_API_SECRET = originalEsusSecret;
      process.env.ESUS_API_URL = originalEsusUrl;
    });

    it('returns ephemeral client credentials with Basic prefix and 5m TTL', () => {
      process.env.ESUS_API_URL = 'https://regulacao-api.saude.gov.br/regulacao-producao/_search';
      process.env.ESUS_API_SECRET = 'dGVzdDp0ZXN0';

      const creds = service.getClientCredentials('user-1', 'import');

      expect(creds).toEqual({
        apiUrl: 'https://regulacao-api.saude.gov.br/regulacao-producao/_search',
        authorization: 'Basic dGVzdDp0ZXN0',
        expiresInMs: 300000,
      });
    });

    it('does not duplicate Basic prefix when ESUS_API_SECRET already includes it', () => {
      process.env.ESUS_API_URL = 'https://regulacao-api.saude.gov.br/regulacao-producao/_search';
      process.env.ESUS_API_SECRET = 'Basic dGVzdDp0ZXN0';

      const creds = service.getClientCredentials('user-1', 'import');

      expect(creds.authorization).toBe('Basic dGVzdDp0ZXN0');
    });

    it('throws BadGatewayException when credentials are missing', () => {
      delete process.env.ESUS_API_SECRET;

      expect(() => service.getClientCredentials('user-1', 'reception')).toThrow(
        'Credenciais do e-SUS Regulação não configuradas no servidor.',
      );
    });
  });

  describe('processBatch (selective entity import)', () => {
    it('imports living patients from finalized requests and skips deceased when only patients is selected', async () => {
      const insertedTables: string[] = [];

      const makeWhereResult = () => {
        const res: any = Promise.resolve([]);
        res.limit = jest.fn().mockResolvedValue([]);
        return res;
      };

      const mockTx = {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockImplementation(makeWhereResult),
          }),
        }),
        insert: jest.fn().mockImplementation((table: any) => {
          insertedTables.push(table?.[Symbol.for('drizzle:Name')] || 'unknown');
          return {
            values: jest.fn().mockResolvedValue([]),
          };
        }),
        update: jest.fn().mockReturnValue({
          set: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]),
          }),
        }),
      };

      const mockDb: any = {
        query: {
          healthCenters: {
            findFirst: jest.fn().mockResolvedValue({ id: 'hc-default' }),
          },
        },
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([{ id: 'profile-medico' }]),
            }),
          }),
        }),
        transaction: jest.fn().mockImplementation(async (cb: any) => cb(mockTx)),
      };

      const localService = new EsusImportService(mockDb, integraSusService);
      const result = await localService.processBatch(
        {
          entities: {
            patients: true,
            doctors: false,
            procedures: false,
            requests: false,
            healthCenters: false,
          },
          hits: [
            {
              _id: 'hit-1',
              _source: {
                coSolicitacao: 'SOL-FINALIZADA-1',
                coSolicitacaoStatus: 5,
                noSolicitacaoStatus: 'ATENDIDA',
                coCnesEstabelecimentoSolicitante: '9999999',
                pacienteNome: 'PACIENTE VIVO MODELO',
                pacienteNuCpf: '11122233344',
                pacienteVivo: true,
              },
            },
            {
              _id: 'hit-2',
              _source: {
                coSolicitacao: 'SOL-OBITO-2',
                coSolicitacaoStatus: 5,
                noSolicitacaoStatus: 'ATENDIDA',
                pacienteNome: 'PACIENTE OBITO MODELO',
                pacienteVivo: false,
                pacienteDtObito: '2025-01-10',
              },
            },
          ],
        },
        'user-admin',
      );

      expect(result.patientsCreated).toBe(1);
      expect(result.patientsDeceasedSkipped).toBe(1);
      expect(result.requestsCreated).toBe(0);
      expect(result.healthCentersCreated).toBe(0);
      expect(result.proceduresCreated).toBe(0);
      expect(result.doctorsProcessed).toBe(0);
      expect(insertedTables).toContain('patients');
      expect(insertedTables).not.toContain('health_centers');
      expect(insertedTables).not.toContain('regulation_requests');
      expect(insertedTables).not.toContain('procedures');
      expect(insertedTables).not.toContain('doctors');
    });

    it('imports doctors from finalized requests without creating patients or requests when only doctors is selected', async () => {
      const insertedTables: string[] = [];

      const makeWhereResult = () => {
        const res: any = Promise.resolve([]);
        res.limit = jest.fn().mockResolvedValue([]);
        return res;
      };

      const mockTx = {
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockImplementation(makeWhereResult),
          }),
        }),
        insert: jest.fn().mockImplementation((table: any) => {
          insertedTables.push(table?.[Symbol.for('drizzle:Name')] || 'unknown');
          return {
            values: jest.fn().mockResolvedValue([]),
          };
        }),
        delete: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      };

      const mockDb: any = {
        query: {
          healthCenters: {
            findFirst: jest.fn().mockResolvedValue({ id: 'hc-default' }),
          },
        },
        select: jest.fn().mockReturnValue({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([{ id: 'profile-medico' }]),
            }),
          }),
        }),
        transaction: jest.fn().mockImplementation(async (cb: any) => cb(mockTx)),
      };

      const localService = new EsusImportService(mockDb, integraSusService);
      const result = await localService.processBatch(
        {
          entities: {
            patients: false,
            doctors: true,
            procedures: false,
            requests: false,
            healthCenters: false,
          },
          hits: [
            {
              _id: 'hit-doc-1',
              _source: {
                coSolicitacao: 'SOL-REALIZADA-9',
                coSolicitacaoStatus: 5,
                noSolicitacaoStatus: 'ATENDIDA',
                pacienteNome: 'PACIENTE NAO IMPORTADO',
                pacienteVivo: true,
                noProfissionalExecutante: 'DR. MEDICO EXECUTANTE MODELO',
                nuCpfProfissionalExecutante: '55566677788',
                nuCrmExecutante: '99999',
              },
            },
          ],
        },
        'user-admin',
      );

      expect(result.doctorsProcessed).toBe(1);
      expect(result.patientsCreated).toBe(0);
      expect(result.requestsCreated).toBe(0);
      expect(insertedTables).toContain('doctors');
      expect(insertedTables).not.toContain('patients');
      expect(insertedTables).not.toContain('regulation_requests');
    });
  });
});
