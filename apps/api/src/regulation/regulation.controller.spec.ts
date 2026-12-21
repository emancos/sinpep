import { ForbiddenException } from '@nestjs/common';
import { RegulationController } from './regulation.controller';

describe('RegulationController', () => {
  let controller: RegulationController;
  let mockService: any;

  beforeEach(() => {
    mockService = {
      createRequest: jest.fn().mockResolvedValue({ id: 'req-1' }),
      findRequestsByHealthCenter: jest.fn().mockResolvedValue({ items: [] }),
      findOne: jest.fn().mockResolvedValue({ id: 'req-1' }),
      resubmitReturnedRequest: jest.fn().mockResolvedValue({ id: 'req-1' }),
      cancelBySolicitor: jest.fn().mockResolvedValue({ id: 'req-1' }),
      getMyScope: jest.fn().mockResolvedValue({ isAdmin: false }),
      findInbox: jest.fn().mockResolvedValue({ items: [] }),
      evaluateRequest: jest.fn().mockResolvedValue({ id: 'req-1' }),
      changeProcedure: jest.fn().mockResolvedValue({ id: 'req-1' }),
      scheduleRequest: jest.fn().mockResolvedValue({ id: 'req-1' }),
      cancelSchedule: jest.fn().mockResolvedValue({ id: 'req-1' }),
      findQuotas: jest.fn().mockResolvedValue([]),
      createQuota: jest.fn().mockResolvedValue({ id: 'q-1' }),
      validateToken: jest.fn().mockResolvedValue({ valid: true }),
    };
    controller = new RegulationController(mockService);
  });

  it('deve delegar createRequest, findOne, resubmitRequest e cancelBySolicitor', async () => {
    const user = { id: 'u-1', healthCenterId: 'hc-1' };
    const files: any[] = [{ originalname: 'doc.pdf' }];

    await controller.createRequest({ patientId: 'p-1' }, files, { user });
    await controller.findOne('req-1', { user });
    await controller.resubmitRequest('req-1', { clinicalJustification: 'Nova' }, files, { user });
    await controller.cancelBySolicitor('req-1', 'Desistência', { user });

    expect(mockService.createRequest).toHaveBeenCalledWith({ patientId: 'p-1' }, files, user);
    expect(mockService.findOne).toHaveBeenCalledWith('req-1', user);
    expect(mockService.resubmitReturnedRequest).toHaveBeenCalledWith(
      'req-1',
      { clinicalJustification: 'Nova' },
      files,
      user,
    );
    expect(mockService.cancelBySolicitor).toHaveBeenCalledWith('req-1', 'Desistência', user);
  });

  describe('findMyCenterRequests', () => {
    it('deve usar healthCenterId do usuário quando não houver queryHealthCenterId', async () => {
      const req = { user: { healthCenterId: 'hc-1' } };
      await controller.findMyCenterRequests('', { page: '1' }, req);
      expect(mockService.findRequestsByHealthCenter).toHaveBeenCalledWith('hc-1', { page: '1' });
    });

    it('deve permitir consulta para unidade presente em linkedHealthCenterIds', async () => {
      const req = { user: { healthCenterId: 'hc-1', linkedHealthCenterIds: ['hc-1', 'hc-2'] } };
      await controller.findMyCenterRequests('hc-2', {}, req);
      expect(mockService.findRequestsByHealthCenter).toHaveBeenCalledWith('hc-2', {});
    });

    it('deve permitir consulta para qualquer unidade quando admin ou regulador municipal', async () => {
      await controller.findMyCenterRequests(
        'hc-99',
        {},
        { user: { permissions: ['admin:access'] } },
      );
      await controller.findMyCenterRequests(
        'hc-88',
        {},
        { user: { isMunicipalRegulator: true } },
      );

      expect(mockService.findRequestsByHealthCenter).toHaveBeenCalledWith('hc-99', {});
      expect(mockService.findRequestsByHealthCenter).toHaveBeenCalledWith('hc-88', {});
    });

    it('deve lançar ForbiddenException quando usuário solicita unidade não vinculada', async () => {
      const req = { user: { healthCenterId: 'hc-1' } };
      await expect(controller.findMyCenterRequests('hc-other', {}, req)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  it('deve delegar endpoints do regulador, cotas e validação de token', async () => {
    const user = { id: 'u-1', healthCenterId: 'hc-1' };

    await controller.getMyScope('hc-2', { user });
    await controller.findInbox({ status: 'PENDENTE' }, { user });
    await controller.evaluateRequest(
      'req-1',
      'DEVOLVER',
      'Falta laudo',
      'ALTA',
      ['ATTACHMENTS'],
      { user, body: { activeHealthCenterId: 'hc-2' } },
    );
    await controller.changeProcedure('req-1', { procedureId: 'p-2' }, { user });
    await controller.scheduleRequest('req-1', { slotId: 'slot-1' }, { user });
    await controller.cancelSchedule('req-1', { reason: 'Paciente faltou' }, { user });
    await controller.findQuotas({ targetDate: '2026-05-01' });
    await controller.createQuota({ type: 'EXAME' });
    await controller.validateToken('ABC123', 'hc-exec', { user });
    await controller.validateToken('XYZ789', '', { user });

    expect(mockService.getMyScope).toHaveBeenCalledWith(user, 'hc-2');
    expect(mockService.findInbox).toHaveBeenCalledWith({ status: 'PENDENTE' }, user);
    expect(mockService.evaluateRequest).toHaveBeenCalledWith(
      'req-1',
      'DEVOLVER',
      'Falta laudo',
      'ALTA',
      user,
      'hc-2',
      ['ATTACHMENTS'],
    );
    expect(mockService.changeProcedure).toHaveBeenCalledWith('req-1', { procedureId: 'p-2' }, user);
    expect(mockService.scheduleRequest).toHaveBeenCalledWith('req-1', { slotId: 'slot-1' }, user);
    expect(mockService.cancelSchedule).toHaveBeenCalledWith(
      'req-1',
      { reason: 'Paciente faltou' },
      user,
    );
    expect(mockService.findQuotas).toHaveBeenCalledWith({ targetDate: '2026-05-01' });
    expect(mockService.createQuota).toHaveBeenCalledWith({ type: 'EXAME' });
    expect(mockService.validateToken).toHaveBeenCalledWith('ABC123', 'hc-exec', user);
    expect(mockService.validateToken).toHaveBeenCalledWith('XYZ789', 'hc-1', user);
  });
});
