import { Test, TestingModule } from '@nestjs/testing';
import { ReceptionController } from './reception.controller';
import { ReceptionService } from './reception.service';
import { NonDoctorGuard } from '../auth/guards/non-doctor.guard';

describe('ReceptionController', () => {
  let controller: ReceptionController;
  let mockService: {
    getEsusSchedule: jest.Mock;
    enqueuePatient: jest.Mock;
    createPatientFromEsus: jest.Mock;
    getQueueSettings: jest.Mock;
    updateQueueSettings: jest.Mock;
    updateQueuePriority: jest.Mock;
    updateQueueStatus: jest.Mock;
  };

  beforeEach(async () => {
    mockService = {
      getEsusSchedule: jest.fn(),
      enqueuePatient: jest.fn(),
      createPatientFromEsus: jest.fn(),
      getQueueSettings: jest.fn(),
      updateQueueSettings: jest.fn(),
      updateQueuePriority: jest.fn(),
      updateQueueStatus: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReceptionController],
      providers: [{ provide: ReceptionService, useValue: mockService }],
    })
      .overrideGuard(NonDoctorGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get<ReceptionController>(ReceptionController);
  });

  it('should delegate getSchedule and postSchedule to ReceptionService', async () => {
    mockService.getEsusSchedule.mockResolvedValue({ specialties: {} });

    await controller.getSchedule('2026-12-01', '2606712', 'true');
    expect(mockService.getEsusSchedule).toHaveBeenLastCalledWith('2026-12-01', '2606712', true);

    await controller.getSchedule('2026-12-01', '2606712', 'false');
    expect(mockService.getEsusSchedule).toHaveBeenLastCalledWith('2026-12-01', '2606712', false);

    const hits = [{ _source: { coSolicitacao: '1' } }];
    await controller.postSchedule('2026-12-01', '2606712', true, hits);
    expect(mockService.getEsusSchedule).toHaveBeenLastCalledWith('2026-12-01', '2606712', true, hits);

    await controller.postSchedule('2026-12-01', '2606712', 'true', undefined);
    expect(mockService.getEsusSchedule).toHaveBeenLastCalledWith('2026-12-01', '2606712', true, undefined);
  });

  it('should delegate enqueuePatient and createPatientFromEsus with actor user id', async () => {
    mockService.enqueuePatient.mockResolvedValueOnce({ id: 'q1' });
    mockService.createPatientFromEsus.mockResolvedValueOnce({ patientId: 'p1' });

    const req = { user: { id: 'user-1' } };
    const esusData = { coSolicitacao: 'S1' };

    await expect(
      controller.enqueuePatient(req, 'p1', 'CARDIO', '2026-12-01', 'S1', esusData, 'PRIORITARIO', 'JKKKPN'),
    ).resolves.toEqual({ id: 'q1' });
    expect(mockService.enqueuePatient).toHaveBeenCalledWith(
      'p1',
      'CARDIO',
      '2026-12-01',
      'S1',
      esusData,
      'PRIORITARIO',
      'user-1',
      'JKKKPN',
    );

    const payload = { esusData };
    await expect(controller.createPatientFromEsus(req, payload)).resolves.toEqual({ patientId: 'p1' });
    expect(mockService.createPatientFromEsus).toHaveBeenCalledWith(payload, 'user-1');
  });

  it('should delegate queue settings, priority, and status updates', async () => {
    mockService.getQueueSettings.mockResolvedValueOnce({ rule: 'PRIORITY_FIRST' });
    mockService.updateQueueSettings.mockResolvedValueOnce({ rule: 'INTERLEAVED' });
    mockService.updateQueuePriority.mockResolvedValueOnce({ id: 'q1', priority: 'PRIORITARIO' });
    mockService.updateQueueStatus.mockResolvedValueOnce({ id: 'q1', status: 'ATENDIDO' });

    await expect(controller.getQueueSettings()).resolves.toEqual({ rule: 'PRIORITY_FIRST' });
    await expect(controller.updateQueueSettings('INTERLEAVED')).resolves.toEqual({ rule: 'INTERLEAVED' });
    await expect(controller.updateQueuePriority('q1', 'PRIORITARIO')).resolves.toEqual({
      id: 'q1',
      priority: 'PRIORITARIO',
    });
    await expect(controller.updateQueueStatus('q1', 'ATENDIDO')).resolves.toEqual({
      id: 'q1',
      status: 'ATENDIDO',
    });
  });
});
