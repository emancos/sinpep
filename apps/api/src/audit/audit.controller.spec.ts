import { AuditController } from './audit.controller';
import { AuditService } from './audit.service';

describe('AuditController', () => {
  let controller: AuditController;
  let auditService: { findLogs: jest.Mock; getSummary: jest.Mock };

  beforeEach(() => {
    auditService = {
      findLogs: jest.fn().mockResolvedValue({ data: [], meta: { total: 0, page: 1, limit: 25, totalPages: 1 } }),
      getSummary: jest.fn().mockResolvedValue({ total: 0, last24h: 0, byResource: [], byAction: [] }),
    };
    controller = new AuditController(auditService as unknown as AuditService);
  });

  it('delegates findLogs query parameters to AuditService', async () => {
    await controller.findLogs('2', '50', 'patients', 'READ_SENSITIVE', 'u-1', 'p-1', '2026-01-01', '2026-12-31', 'ana');

    expect(auditService.findLogs).toHaveBeenCalledWith({
      page: 2,
      limit: 50,
      resource: 'patients',
      action: 'READ_SENSITIVE',
      actorUserId: 'u-1',
      resourceId: 'p-1',
      dateFrom: '2026-01-01',
      dateTo: '2026-12-31',
      search: 'ana',
    });
  });

  it('delegates getSummary to AuditService', async () => {
    await controller.getSummary();
    expect(auditService.getSummary).toHaveBeenCalledTimes(1);
  });
});
