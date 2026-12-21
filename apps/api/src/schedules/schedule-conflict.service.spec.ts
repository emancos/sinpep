import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import axios from 'axios';
import { ScheduleConflictService } from './schedule-conflict.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('ScheduleConflictService', () => {
  let service: ScheduleConflictService;
  const originalEnv = process.env;

  const mockDb = {
    query: {
      doctors: { findFirst: jest.fn() },
      schedules: { findMany: jest.fn() },
    },
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.ESUS_API_SECRET;
    delete process.env.ESUS_API_URL;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ScheduleConflictService,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
      ],
    }).compile();

    service = module.get<ScheduleConflictService>(ScheduleConflictService);
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('checkConflicts - SINPeP local schedule conflicts', () => {
    it('should return no conflicts when existing schedules do not overlap in dates, days, or times', async () => {
      mockDb.query.doctors.findFirst.mockResolvedValue({ id: 'doc-1', user: { name: 'Dr. A' } });
      mockDb.query.schedules.findMany.mockResolvedValue([
        // Non-overlapping dates
        {
          id: 'sch-date',
          startDate: '2026-01-01',
          endDate: '2026-01-31',
          startTime: '08:00',
          endTime: '12:00',
          daysOfWeek: ['SEGUNDA'],
        },
        // Non-overlapping days
        {
          id: 'sch-day',
          startDate: '2026-12-01',
          endDate: '2026-12-31',
          startTime: '08:00',
          endTime: '12:00',
          daysOfWeek: ['QUARTA'],
        },
        // Non-overlapping times (adjacent 12:00-16:00)
        {
          id: 'sch-time',
          startDate: '2026-12-01',
          endDate: '2026-12-31',
          startTime: '12:00',
          endTime: '16:00',
          daysOfWeek: ['SEGUNDA'],
        },
      ]);

      const res = await service.checkConflicts({
        doctorId: 'doc-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        startTime: '08:00',
        endTime: '12:00',
        daysOfWeek: ['SEGUNDA'],
      });

      expect(res.hasBlockingConflict).toBe(false);
      expect(res.hasWarning).toBe(false);
      expect(res.conflicts).toHaveLength(0);
    });

    it('should detect BLOCKING conflict when dates, days, and times overlap', async () => {
      mockDb.query.doctors.findFirst.mockResolvedValue({ id: 'doc-1', user: { name: 'Dr. A' } });
      mockDb.query.schedules.findMany.mockResolvedValue([
        {
          id: 'sch-1',
          startDate: '2026-12-01',
          endDate: '2026-12-31',
          startTime: '09:00',
          endTime: '13:00',
          daysOfWeek: ['SEGUNDA', 'QUARTA'],
          procedure: { name: 'CONSULTA EM CARDIOLOGIA' },
          procedureGroup: null,
          executingHealthCenter: { name: 'POLICLÍNICA CENTRAL' },
        },
        {
          id: 'sch-2',
          startDate: '2026-12-10',
          endDate: '2026-12-20',
          startTime: '08:00',
          endTime: '10:00',
          daysOfWeek: ['SEGUNDA'],
          procedure: null,
          procedureGroup: { name: 'GRUPO USG' },
          executingHealthCenter: null,
        },
        {
          id: 'sch-3',
          startDate: '2026-12-10',
          endDate: '2026-12-20',
          startTime: '08:00',
          endTime: '10:00',
          daysOfWeek: ['SEGUNDA'],
          procedure: null,
          procedureGroup: null,
          executingHealthCenter: null,
        },
      ]);

      const res = await service.checkConflicts({
        doctorId: 'doc-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        startTime: '08:00',
        endTime: '12:00',
        daysOfWeek: ['SEGUNDA'],
        excludeScheduleId: 'sch-exclude',
      });

      expect(res.hasBlockingConflict).toBe(true);
      expect(res.hasWarning).toBe(false);
      expect(res.conflicts).toHaveLength(3);
      expect(res.conflicts[0]).toMatchObject({
        source: 'SINPEP',
        severity: 'BLOCKING',
        details: {
          scheduleId: 'sch-1',
          procedure: 'CONSULTA EM CARDIOLOGIA',
          healthCenter: 'POLICLÍNICA CENTRAL',
          days: ['SEGUNDA'],
        },
      });
      expect(res.conflicts[1].message).toContain('GRUPO USG');
      expect(res.conflicts[1].message).toContain('Unidade');
      expect(res.conflicts[2].message).toContain('Atendimento');
    });
  });

  describe('checkConflicts - e-SUS Regulação warnings', () => {
    it('should process directly supplied esusHits and generate a WARNING conflict', async () => {
      mockDb.query.doctors.findFirst.mockResolvedValue({ id: 'doc-1' });
      mockDb.query.schedules.findMany.mockResolvedValue([]);

      // 2026-12-07 is SEGUNDA, 2026-12-08 is TERCA
      const res = await service.checkConflicts({
        doctorId: 'doc-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        startTime: '07:00',
        endTime: '12:00',
        daysOfWeek: ['SEGUNDA'],
        esusHits: [
          null,
          { _source: { dtMarcacao: '2026-12-07', hrMarcacao: '08:30', noProcedimentoInterno: 'CARDIO', pacienteNome: 'Maria', noEstabelecimentoExecutante: 'UBS 1' } },
          // Default hrMarcacao = '07:00' and default procedure = 'CONSULTA'
          { dtMarcacao: '2026-12-07', pacienteNome: 'João' },
          // Wrong day of week (TERCA) -> ignored
          { dtMarcacao: '2026-12-08', hrMarcacao: '08:00' },
          // Outside time range -> ignored
          { dtMarcacao: '2026-12-07', hrMarcacao: '14:00' },
          // Missing dtMarcacao -> ignored
          { hrMarcacao: '08:00' },
        ],
      });

      expect(res.hasBlockingConflict).toBe(false);
      expect(res.hasWarning).toBe(true);
      expect(res.conflicts).toHaveLength(1);
      expect(res.conflicts[0]).toMatchObject({
        source: 'ESUS',
        severity: 'WARNING',
        details: {
          totalAppointments: 2,
          sampleDates: ['2026-12-07'],
          procedures: ['CARDIO', 'CONSULTA'],
          units: ['UBS 1'],
        },
      });
    });

    it('should match esusHits on any day when daysOfWeek is empty', async () => {
      mockDb.query.doctors.findFirst.mockResolvedValue({ id: 'doc-1' });
      mockDb.query.schedules.findMany.mockResolvedValue([]);

      const res = await service.checkConflicts({
        doctorId: 'doc-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        startTime: '08:00',
        endTime: '12:00',
        daysOfWeek: [],
        esusHits: [{ dtMarcacao: '2026-12-08', hrMarcacao: '09:00', noProcedimentoInterno: 'EXAME' }],
      });

      expect(res.hasWarning).toBe(true);
      expect(res.conflicts[0].details.totalAppointments).toBe(1);
    });

    it('should query remote e-SUS API when ESUS_API_SECRET is configured and doctor has identifiers', async () => {
      process.env.ESUS_API_SECRET = 'secret-token';
      process.env.ESUS_API_URL = 'https://esus.example.com/_search';

      mockDb.query.doctors.findFirst.mockResolvedValue({
        id: 'doc-1',
        cns: '123456789012345',
        cpf: '11122233344',
        user: { name: 'Dr. Silva' },
      });
      mockDb.query.schedules.findMany.mockResolvedValue([]);

      mockedAxios.post.mockResolvedValue({
        data: {
          hits: {
            hits: [
              { _source: { dtMarcacao: '2026-12-07', hrMarcacao: '09:30', noProcedimentoInterno: 'CONSULTA' } },
            ],
          },
        },
      } as any);

      const res = await service.checkConflicts({
        doctorId: 'doc-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        startTime: '08:00',
        endTime: '12:00',
        daysOfWeek: ['SEGUNDA'],
      });

      expect(mockedAxios.post).toHaveBeenCalledWith(
        'https://esus.example.com/_search',
        expect.any(Object),
        expect.objectContaining({
          headers: expect.objectContaining({ Authorization: 'Basic secret-token' }),
        }),
      );
      expect(res.hasWarning).toBe(true);
    });

    it('should preserve Basic prefix in ESUS_API_SECRET and swallow remote e-SUS errors gracefully', async () => {
      process.env.ESUS_API_SECRET = 'Basic already-prefixed';

      mockDb.query.doctors.findFirst.mockResolvedValue({
        id: 'doc-1',
        cns: '123456789012345',
        user: { name: 'Dr. Silva' },
      });
      mockDb.query.schedules.findMany.mockResolvedValue([]);
      mockedAxios.post.mockRejectedValue(new Error('Network timeout'));

      const res = await service.checkConflicts({
        doctorId: 'doc-1',
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        startTime: '08:00',
        endTime: '12:00',
        daysOfWeek: ['SEGUNDA'],
      });

      expect(mockedAxios.post).toHaveBeenCalledWith(
        'https://regulacao-api.saude.gov.br/regulacao-producao/_search',
        expect.any(Object),
        expect.objectContaining({
          headers: expect.objectContaining({ Authorization: 'Basic already-prefixed' }),
        }),
      );
      expect(res.hasBlockingConflict).toBe(false);
      expect(res.hasWarning).toBe(false);
    });
  });

  describe('validateAntiConflict', () => {
    it('should throw BadRequestException when a blocking conflict exists', async () => {
      jest.spyOn(service, 'checkConflicts').mockResolvedValue({
        hasBlockingConflict: true,
        hasWarning: false,
        conflicts: [
          {
            source: 'SINPEP',
            severity: 'BLOCKING',
            title: 'Conflito',
            message: 'Conflito bloqueante detectado',
          },
        ],
      });

      await expect(
        service.validateAntiConflict('doc-1', '2026-12-01', '2026-12-31', '08:00', '12:00', ['SEGUNDA'], 'sch-1'),
      ).rejects.toThrow(new BadRequestException('Conflito bloqueante detectado'));
    });

    it('should resolve when there are no blocking conflicts', async () => {
      jest.spyOn(service, 'checkConflicts').mockResolvedValue({
        hasBlockingConflict: false,
        hasWarning: true,
        conflicts: [
          {
            source: 'ESUS',
            severity: 'WARNING',
            title: 'Alerta',
            message: 'Apenas aviso',
          },
        ],
      });

      await expect(
        service.validateAntiConflict('doc-1', '2026-12-01', '2026-12-31', '08:00', '12:00', ['SEGUNDA']),
      ).resolves.toBeUndefined();
    });
  });
});
