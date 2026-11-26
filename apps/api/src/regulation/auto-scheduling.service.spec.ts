import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AutoSchedulingService } from './auto-scheduling.service';
import { DATABASE_CONNECTION } from '../database/database.constants';
import { EventsGateway } from '../events/events.gateway';

describe('AutoSchedulingService', () => {
  let service: AutoSchedulingService;
  let mockDb: any;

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
      },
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

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AutoSchedulingService,
        { provide: DATABASE_CONNECTION, useValue: mockDb },
        { provide: EventsGateway, useValue: { server: { emit: jest.fn() } } },
      ],
    }).compile();

    service = module.get<AutoSchedulingService>(AutoSchedulingService);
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
});
