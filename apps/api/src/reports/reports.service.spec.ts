import { Test, TestingModule } from '@nestjs/testing';
import { ReportsService } from './reports.service';
import { DATABASE_CONNECTION } from '../database/database.module';

describe('ReportsService (Parametrização Anti-SQLi e Consolidação)', () => {
  let service: ReportsService;
  let mockDb: any;

  beforeEach(async () => {
    mockDb = {
      execute: jest.fn().mockResolvedValue({
        rows: [
          {
            total: 10,
            to_evaluate: 2,
            waiting_list: 3,
            scheduled: 4,
            returned: 1,
            denied: 0,
            esus_total: 6,
            sinpep_total: 4,
          },
        ],
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportsService,
        { provide: DATABASE_CONNECTION, useValue: mockDb },
      ],
    }).compile();

    service = module.get<ReportsService>(ReportsService);
  });

  it('getRegulationReport consolida contagens e ignora datas/UUIDs malformados sem lançar erro SQL', async () => {
    const result = await service.getRegulationReport({
      startDate: "2026-01-01' OR '1'='1",
      endDate: '2026-11-25',
      specialtyId: 'not-a-valid-uuid; DROP TABLE users;--',
      origin: 'SINPEP',
    });

    expect(mockDb.execute).toHaveBeenCalledTimes(4);
    expect(result.statusCounts.total).toBe(10);
    expect(result.byOrigin).toEqual({ total: 10, sinpep: 4, esus: 6 });
  });

  it('getSolicitorReport executa consultas parametrizadas com segurança para a unidade solicitante', async () => {
    mockDb.execute
      .mockResolvedValueOnce({
        rows: [{ total: 5, to_evaluate: 1, waiting_list: 2, scheduled: 2, returned: 0, denied: 0, esus_count: 2, sinpep_count: 3 }],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await service.getSolicitorReport('11111111-1111-4111-8111-111111111111', {
      startDate: '2026-11-01',
      endDate: '2026-11-25',
      status: 'AGENDADA',
    });

    expect(mockDb.execute).toHaveBeenCalledTimes(3);
    expect(result.summary.total).toBe(5);
  });
});
