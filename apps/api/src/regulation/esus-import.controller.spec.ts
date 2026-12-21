import { ForbiddenException } from '@nestjs/common';
import { EsusImportController } from './esus-import.controller';

describe('EsusImportController', () => {
  let controller: EsusImportController;
  let mockService: any;

  beforeEach(() => {
    mockService = {
      getConfig: jest.fn().mockReturnValue({ index: 'esus' }),
      getClientCredentials: jest.fn().mockReturnValue({ token: 'abc' }),
      queryOpenSearch: jest.fn().mockResolvedValue({ hits: [] }),
      getJobs: jest.fn().mockResolvedValue([]),
      createJob: jest.fn().mockResolvedValue({ id: 'job-1' }),
      processBatch: jest.fn().mockResolvedValue({ processed: 1 }),
      completeJob: jest.fn().mockResolvedValue({ status: 'COMPLETED' }),
      failJob: jest.fn().mockResolvedValue({ status: 'FAILED' }),
    };
    controller = new EsusImportController(mockService);
  });

  it('deve delegar getConfig, queryOpenSearch e getJobs', async () => {
    expect(controller.getConfig()).toEqual({ index: 'esus' });
    await controller.queryOpenSearch({ size: 10 });
    await controller.getJobs();

    expect(mockService.getConfig).toHaveBeenCalled();
    expect(mockService.queryOpenSearch).toHaveBeenCalledWith({ size: 10 });
    expect(mockService.getJobs).toHaveBeenCalled();
  });

  it('deve emitir credenciais efêmeras com headers no-store quando usuário tem permissão permitida', () => {
    const res = { setHeader: jest.fn() } as any;
    const req = { user: { id: 'u-1', permissions: ['schedules:book'] } };

    const result = controller.getClientCredentials(req, res, 'schedules');

    expect(res.setHeader).toHaveBeenCalledWith(
      'Cache-Control',
      'no-store, no-cache, must-revalidate, private',
    );
    expect(res.setHeader).toHaveBeenCalledWith('Pragma', 'no-cache');
    expect(mockService.getClientCredentials).toHaveBeenCalledWith('u-1', 'schedules');
    expect(result).toEqual({ token: 'abc' });
  });

  it('deve lançar ForbiddenException em getClientCredentials quando usuário não tem permissão', () => {
    const res = { setHeader: jest.fn() } as any;

    expect(() =>
      controller.getClientCredentials({ user: { id: 'u-1', permissions: ['other:read'] } }, res),
    ).toThrow(ForbiddenException);

    expect(() => controller.getClientCredentials({ user: { id: 'u-1' } }, res)).toThrow(
      ForbiddenException,
    );
  });

  it('deve delegar createJob, processBatch, completeJob e failJob (com fallback de mensagem)', async () => {
    const req = { user: { id: 'u-1' } };

    await controller.createJob({ filters: {} } as any, req);
    await controller.processBatch({ jobId: 'job-1', items: [] } as any, req);
    await controller.completeJob('job-1', { totalProcessed: 5 });
    await controller.failJob('job-1', 'Timeout');
    await controller.failJob('job-2', '');

    expect(mockService.createJob).toHaveBeenCalledWith({ filters: {} }, 'u-1');
    expect(mockService.processBatch).toHaveBeenCalledWith({ jobId: 'job-1', items: [] }, 'u-1');
    expect(mockService.completeJob).toHaveBeenCalledWith('job-1', { totalProcessed: 5 });
    expect(mockService.failJob).toHaveBeenCalledWith('job-1', 'Timeout');
    expect(mockService.failJob).toHaveBeenCalledWith(
      'job-2',
      'Erro desconhecido durante a importação.',
    );
  });
});
