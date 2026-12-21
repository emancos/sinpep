import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AutoSchedulingService } from './auto-scheduling.service';
import { DATABASE_CONNECTION } from '../database/database.constants';
import { EventsGateway } from '../events/events.gateway';

describe('AutoSchedulingService', () => {
  let service: AutoSchedulingService;
  let mockDb: any;
  let mockEventsGateway: any;

  beforeEach(async () => {
    mockDb = {
      query: {
        autoSchedulingRules: {
          findMany: jest.fn().mockResolvedValue([]),
          findFirst: jest.fn(),
        },
        autoSchedulingRuns: {
          findMany: jest.fn().mockResolvedValue([]),
        },
        regulationRequests: {
          findMany: jest.fn().mockResolvedValue([]),
          findFirst: jest.fn(),
        },
        scheduleSlots: {
          findMany: jest.fn().mockResolvedValue([]),
          findFirst: jest.fn(),
        },
      },
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 0 }]),
        }),
      }),
      execute: jest.fn().mockResolvedValue({ rows: [] }),
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockResolvedValue(undefined),
      }),
      update: jest.fn().mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(undefined),
        }),
      }),
      delete: jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      }),
    };

    mockEventsGateway = { server: { emit: jest.fn() } };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AutoSchedulingService,
        { provide: DATABASE_CONNECTION, useValue: mockDb },
        { provide: EventsGateway, useValue: mockEventsGateway },
      ],
    }).compile();

    service = module.get<AutoSchedulingService>(AutoSchedulingService);
  });

  describe('getWaitingList', () => {
    it('deve aplicar todos os filtros e calcular fallback de scoreBreakdown para diferentes prioridades e idades', async () => {
      const daysAgo = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
      const now = new Date();
      const birth85 = `${now.getFullYear() - 85}-01-01`;
      const birth65 = `${now.getFullYear() - 65}-12-31T00:00:00`;
      const birth30 = `${now.getFullYear() - 30}-01-01`;

      mockDb.query.regulationRequests.findMany.mockResolvedValueOnce([
        {
          id: 'req-1',
          createdAt: daysAgo,
          priority: 'URGENTE',
          clinicalScore: 810,
          scoreBreakdown: null,
          patient: { id: 'p-1', name: 'Maria', birthDate: birth85 },
        },
        {
          id: 'req-2',
          createdAt: daysAgo,
          priority: 'PRIORITARIO',
          clinicalScore: 310,
          scoreBreakdown: null,
          patient: { id: 'p-2', name: 'José', birthDate: birth65 },
        },
        {
          id: 'req-3',
          createdAt: daysAgo,
          priority: 'ROTINA',
          clinicalScore: 0,
          scoreBreakdown: {
            waitingDays: 5,
            waitingPoints: 5,
            priority: 'ROTINA',
            priorityPoints: 0,
            age: 30,
            elderlyPoints: 0,
            pcdPoints: 0,
            totalScore: 5,
          },
          patient: { id: 'p-3', name: 'Ana', birthDate: birth30 },
        },
        {
          id: 'req-4',
          createdAt: daysAgo,
          priority: 'ROTINA',
          clinicalScore: 0,
          scoreBreakdown: null,
          patient: { id: 'p-4', name: 'Sem Data', birthDate: 'invalid-date' },
        },
      ]);

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ count: 4 }]),
        }),
      });

      mockDb.execute
        .mockResolvedValueOnce({
          rows: [
            {
              total_waiting: 12,
              average_waiting_days: 7,
              urgency_count: 2,
              priority_count: 3,
            },
          ],
        })
        .mockResolvedValueOnce({
          rows: [{ available_slots_count: 15 }],
        });

      const result = await service.getWaitingList({
        page: 2,
        limit: 10,
        procedureId: 'proc-1',
        procedureGroupId: 'grp-1',
        specialtyId: 'spec-1',
        priority: 'URGENTE',
        requestingHealthCenterId: 'hc-1',
        minWaitingDays: 2,
        maxWaitingDays: 30,
        search: '123.456.789-00',
      });

      expect(result.total).toBe(4);
      expect(result.page).toBe(2);
      expect(result.limit).toBe(10);
      expect(result.items).toHaveLength(4);
      expect(result.items[0].queuePosition).toBe(11);
      expect(result.items[0].scoreBreakdown.priorityPoints).toBe(500);
      expect(result.items[0].scoreBreakdown.elderlyPoints).toBe(300);
      expect(result.items[1].scoreBreakdown.priorityPoints).toBe(200);
      expect(result.items[1].scoreBreakdown.elderlyPoints).toBe(100);
      expect(result.items[2].score).toBe(5);
      expect(result.items[3].age).toBe(0);
      expect(result.kpis).toEqual({
        totalWaiting: 12,
        averageWaitingDays: 7,
        urgencyCount: 2,
        priorityCount: 3,
        availableSlotsCount: 15,
      });
    });

    it('deve suportar retorno de db.execute como array direto e busca sem dígitos', async () => {
      mockDb.query.regulationRequests.findMany.mockResolvedValueOnce([]);
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });
      mockDb.execute
        .mockResolvedValueOnce([{ total_waiting: 1, average_waiting_days: 3, urgency_count: 0, priority_count: 1 }])
        .mockResolvedValueOnce([{ available_slots_count: 5 }]);

      const result = await service.getWaitingList({
        priority: 'ALL',
        requestingHealthCenterId: 'ALL',
        search: 'Maria',
      });

      expect(result.total).toBe(0);
      expect(result.kpis.totalWaiting).toBe(1);
      expect(result.kpis.availableSlotsCount).toBe(5);
    });
  });

  describe('Regras (CRUD)', () => {
    it('deve listar regras de agendamento automático', async () => {
      mockDb.query.autoSchedulingRules.findMany.mockResolvedValueOnce([{ id: 'r-1' }]);
      const rules = await service.getRules();
      expect(rules).toEqual([{ id: 'r-1' }]);
    });

    it('deve rejeitar criação de regra com nome menor que 3 caracteres', async () => {
      await expect(service.createRule({ ruleName: 'AB' })).rejects.toThrow(BadRequestException);
      expect(mockDb.insert).not.toHaveBeenCalled();
    });

    it('deve criar regra com pesos padrão quando campos opcionais não são informados', async () => {
      mockDb.query.autoSchedulingRules.findFirst.mockResolvedValueOnce({
        id: 'rule-1',
        ruleName: 'Regra Dermatologia',
        weightPriorityUrgency: 500,
      });

      const created = await service.createRule({
        ruleName: '  Regra Dermatologia  ',
        procedureId: 'proc-derm',
      });

      expect(mockDb.insert).toHaveBeenCalled();
      expect(created?.ruleName).toBe('Regra Dermatologia');
    });

    it('deve lançar NotFoundException ao atualizar regra inexistente', async () => {
      mockDb.query.autoSchedulingRules.findFirst.mockResolvedValueOnce(null);

      await expect(service.updateRule('inexistente', { isActive: false })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('deve atualizar regra existente e retornar o registro atualizado', async () => {
      mockDb.query.autoSchedulingRules.findFirst
        .mockResolvedValueOnce({ id: 'r-1', ruleName: 'Antiga' })
        .mockResolvedValueOnce({ id: 'r-1', ruleName: 'Nova', isActive: false });

      const updated = await service.updateRule('r-1', { ruleName: 'Nova', isActive: false });
      expect(mockDb.update).toHaveBeenCalled();
      expect(updated?.isActive).toBe(false);
    });

    it('deve lançar NotFoundException ao excluir regra inexistente', async () => {
      mockDb.query.autoSchedulingRules.findFirst.mockResolvedValueOnce(null);
      await expect(service.deleteRule('missing')).rejects.toThrow(NotFoundException);
    });

    it('deve excluir regra existente com sucesso', async () => {
      mockDb.query.autoSchedulingRules.findFirst.mockResolvedValueOnce({ id: 'r-1' });
      const res = await service.deleteRule('r-1');
      expect(mockDb.delete).toHaveBeenCalled();
      expect(res).toEqual({ success: true });
    });
  });

  describe('simulate', () => {
    it('deve retornar resumo zerado quando fila de espera estiver vazia', async () => {
      jest.spyOn(service, 'getWaitingList').mockResolvedValueOnce({
        items: [],
        total: 0,
        page: 1,
        limit: 20,
        kpis: {
          totalWaiting: 0,
          averageWaitingDays: 0,
          urgencyCount: 0,
          priorityCount: 0,
          availableSlotsCount: 0,
        },
      });

      const result = await service.simulate({ procedureId: 'proc-1' });
      expect(result.summary.totalRequestsEvaluated).toBe(0);
      expect(result.matches).toEqual([]);
      expect(result.unmatched).toEqual([]);
    });

    it('deve realizar match determinístico por procedimento, por grupo (com e sem enabledProcedureIds) e registrar unmatched', async () => {
      jest.spyOn(service, 'getWaitingList').mockResolvedValueOnce({
        items: [
          {
            id: 'req-proc',
            protocolNumber: 'REG-1',
            procedureId: 'proc-1',
            procedureGroupId: null,
            score: 500,
            scoreBreakdown: { totalScore: 500 },
            patient: { name: 'Pac 1' },
            procedure: { name: 'Raio-X' },
          },
          {
            id: 'req-grp-enabled',
            protocolNumber: 'REG-2',
            procedureId: 'proc-2',
            procedureGroupId: 'grp-1',
            score: 400,
            scoreBreakdown: { totalScore: 400 },
            patient: { name: 'Pac 2' },
            procedureGroup: { name: 'Imagem' },
          },
          {
            id: 'req-grp-all',
            protocolNumber: 'REG-3',
            procedureId: 'proc-3',
            procedureGroupId: 'grp-2',
            score: 300,
            scoreBreakdown: { totalScore: 300 },
            patient: { name: 'Pac 3' },
            procedureGroup: { name: 'Lab' },
          },
          {
            id: 'req-unmatched',
            protocolNumber: 'REG-4',
            procedureId: 'proc-blocked',
            procedureGroupId: 'grp-1',
            score: 200,
            scoreBreakdown: { totalScore: 200 },
            patient: { name: 'Pac 4' },
          },
        ] as any,
        total: 4,
        page: 1,
        limit: 20,
        kpis: {} as any,
      });

      mockDb.query.autoSchedulingRules.findMany.mockResolvedValueOnce([
        { procedureId: 'proc-1', minLeadTimeDays: 2, maxScheduleHorizonDays: 30 },
      ]);

      mockDb.query.scheduleSlots.findMany.mockResolvedValueOnce([
        { id: 'slot-inactive', schedule: { isActive: false, procedureId: 'proc-1' } },
        { id: 'slot-1', date: '2026-06-01', time: '08:00', schedule: { isActive: true, procedureId: 'proc-1' } },
        {
          id: 'slot-2',
          date: '2026-06-01',
          time: '09:00',
          schedule: { isActive: true, procedureGroupId: 'grp-1', enabledProcedureIds: ['proc-2'] },
        },
        {
          id: 'slot-3',
          date: '2026-06-01',
          time: '10:00',
          schedule: { isActive: true, procedureGroupId: 'grp-2', enabledProcedureIds: [] },
        },
      ]);

      const result = await service.simulate({ procedureId: 'proc-1' });

      expect(result.summary.totalRequestsEvaluated).toBe(4);
      expect(result.summary.totalMatchesProposed).toBe(3);
      expect(result.summary.totalUnmatched).toBe(1);
      expect(result.matches.map((m) => m.scheduleSlotId)).toEqual(['slot-1', 'slot-2', 'slot-3']);
      expect(result.unmatched[0].requestId).toBe('req-unmatched');
      expect(result.unmatched[0].procedureName).toBe('Não especificado');
    });
  });

  describe('execute', () => {
    it('deve lançar BadRequestException quando lista de matches estiver vazia', async () => {
      await expect(
        service.execute({ mode: 'EFETIVO_MANUAL', matches: [] }),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve efetivar agendamentos válidos e emitir evento websocket', async () => {
      mockDb.query.scheduleSlots.findFirst.mockResolvedValueOnce({
        id: 'slot-1',
        date: '2026-06-10',
        time: '08:30',
        schedule: {
          executingHealthCenterId: 'hc-exec',
          executingHealthCenter: { name: 'Policlínica' },
          doctor: { user: { name: 'Dra. Carla' } },
        },
      });
      mockDb.query.regulationRequests.findFirst.mockResolvedValueOnce({
        id: 'req-1',
        patientId: 'pat-1',
        status: 'PENDENTE_AGENDAMENTO',
        confirmationToken: null,
      });

      const res = await service.execute(
        {
          mode: 'EFETIVO_MANUAL',
          matches: [
            {
              regulationRequestId: 'req-1',
              scheduleSlotId: 'slot-1',
              calculatedScore: 650,
              scoreBreakdownJson: '{"totalScore":650}',
            },
          ],
          notes: 'Lote matutino',
        },
        { id: 'user-1' },
      );

      expect(res.totalConfirmed).toBe(1);
      expect(res.totalFailed).toBe(0);
      expect(res.successes[0].confirmationToken).toMatch(/^SB-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      expect(mockDb.update).toHaveBeenCalledTimes(2);
      expect(mockDb.insert).toHaveBeenCalledTimes(3);
      expect(mockEventsGateway.server.emit).toHaveBeenCalledWith(
        'regulation_updated',
        expect.objectContaining({ type: 'AUTO_SCHEDULING_COMPLETED', totalConfirmed: 1 }),
      );
    });

    it('deve tratar falhas parciais (vaga ocupada, solicitação alterada e erro de banco)', async () => {
      // Match 1: sucesso (modo cron, token já existente)
      mockDb.query.scheduleSlots.findFirst
        .mockResolvedValueOnce({
          id: 'slot-ok',
          date: '2026-06-10',
          time: '09:00',
          schedule: { executingHealthCenterId: 'hc-1' },
        })
        // Match 2: vaga indisponível
        .mockResolvedValueOnce(null)
        // Match 3: vaga ok, mas solicitação indisponível
        .mockResolvedValueOnce({ id: 'slot-3', schedule: {} })
        // Match 4: exceção no banco
        .mockRejectedValueOnce(new Error('DB deadlock'));

      mockDb.query.regulationRequests.findFirst
        .mockResolvedValueOnce({
          id: 'req-ok',
          patientId: 'pat-1',
          status: 'PENDENTE_AGENDAMENTO',
          confirmationToken: 'SB-AAAA-BBBB',
        })
        .mockResolvedValueOnce({ id: 'req-2' })
        .mockResolvedValueOnce(null);

      const res = await service.execute({
        mode: 'EFETIVO_AUTOMATICO_CRON',
        matches: [
          { regulationRequestId: 'req-ok', scheduleSlotId: 'slot-ok', calculatedScore: 500 },
          { regulationRequestId: 'req-2', scheduleSlotId: 'slot-2', calculatedScore: 400 },
          { regulationRequestId: 'req-3', scheduleSlotId: 'slot-3', calculatedScore: 300 },
          { regulationRequestId: 'req-4', scheduleSlotId: 'slot-4', calculatedScore: 200 },
        ],
      });

      expect(res.totalConfirmed).toBe(1);
      expect(res.totalFailed).toBe(3);
      expect(res.successes[0].confirmationToken).toBe('SB-AAAA-BBBB');
      expect(res.failures[0].reason).toContain('Vaga já preenchida');
      expect(res.failures[1].reason).toContain('Solicitação já agendada');
      expect(res.failures[2].reason).toBe('DB deadlock');
    });

    it('deve marcar run como CANCELADO quando todos os matches falharem', async () => {
      mockDb.query.scheduleSlots.findFirst.mockResolvedValueOnce(null);
      mockDb.query.regulationRequests.findFirst.mockResolvedValueOnce(null);

      const res = await service.execute({
        mode: 'EFETIVO_MANUAL',
        matches: [{ regulationRequestId: 'req-x', scheduleSlotId: 'slot-x', calculatedScore: 100 }],
      });

      expect(res.totalConfirmed).toBe(0);
      expect(res.totalFailed).toBe(1);
    });
  });

  describe('getRuns', () => {
    it('deve retornar histórico de execuções', async () => {
      mockDb.query.autoSchedulingRuns.findMany.mockResolvedValueOnce([{ id: 'run-1' }]);
      const runs = await service.getRuns();
      expect(runs).toEqual([{ id: 'run-1' }]);
    });
  });
});
