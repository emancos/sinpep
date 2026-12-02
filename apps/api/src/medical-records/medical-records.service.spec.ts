import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { MedicalRecordsService } from './medical-records.service';
import { StorageService } from '../storage/storage.service';
import { EventsGateway } from '../events/events.gateway';

describe('MedicalRecordsService', () => {
  let service: MedicalRecordsService;
  let mockDb: any;
  let mockStorageService: any;
  let mockEventsGateway: any;

  beforeEach(async () => {
    mockDb = {
      query: {
        patients: { findFirst: jest.fn() },
        medicalRecords: { findFirst: jest.fn(), findMany: jest.fn() },
        doctors: { findFirst: jest.fn() },
        doctorSpecialties: { findMany: jest.fn() },
      },
      select: jest.fn().mockReturnValue({
        from: jest.fn().mockResolvedValue([{ id: 'rec-1' }, { id: 'rec-2' }]),
      }),
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockResolvedValue(undefined),
      }),
      update: jest.fn().mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue(undefined),
        }),
      }),
    };

    mockStorageService = {
      uploadFile: jest.fn().mockResolvedValue('file-drive-123'),
    };

    mockEventsGateway = {
      server: { emit: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MedicalRecordsService,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
        { provide: StorageService, useValue: mockStorageService },
        { provide: EventsGateway, useValue: mockEventsGateway },
      ],
    }).compile();

    service = module.get<MedicalRecordsService>(MedicalRecordsService);
  });

  it('deve lançar NotFoundException ao criar prontuário para paciente inexistente', async () => {
    mockDb.query.patients.findFirst.mockResolvedValueOnce(null);

    await expect(
      service.create('pat-inexistente', 'doc-1', { clinicalDataReviewed: 'true' }, []),
    ).rejects.toThrow(NotFoundException);
  });

  it('deve exigir clinicalDataReviewed = true ao salvar prontuário', async () => {
    mockDb.query.patients.findFirst.mockResolvedValueOnce({ id: 'pat-1', name: 'PACIENTE MODELO' });

    await expect(
      service.create('pat-1', 'doc-1', { clinicalDataReviewed: 'false' }, []),
    ).rejects.toThrow(BadRequestException);
  });

  it('deve salvar prontuário, atualizar fila para ATENDIDO e emitir evento WebSocket', async () => {
    mockDb.query.patients.findFirst.mockResolvedValueOnce({ id: 'pat-1', name: 'PACIENTE MODELO' });
    mockDb.query.medicalRecords.findFirst.mockResolvedValueOnce({
      id: 'rec-new',
      patientId: 'pat-1',
      cid10: 'L20.9',
    });

    const result = await service.create(
      'pat-1',
      'doc-1',
      {
        clinicalDataReviewed: 'true',
        observation: 'Paciente orientado.',
        cid10: 'L20.9',
        medications: JSON.stringify([{ name: 'Hidratante', dosage: '2x/dia' }]),
      },
      [],
    );

    expect(result.id).toBe('rec-new');
    expect(mockDb.insert).toHaveBeenCalled();
    expect(mockDb.update).toHaveBeenCalled();
    expect(mockEventsGateway.server.emit).toHaveBeenCalledWith('queue_updated', {
      patientId: 'pat-1',
      status: 'ATENDIDO',
    });
  });

  it('deve bloquear IDOR em findOne quando prontuário pertence a outro paciente', async () => {
    mockDb.query.medicalRecords.findFirst.mockResolvedValueOnce({
      id: 'rec-1',
      patientId: 'pat-real',
    });

    await expect(service.findOne('rec-1', 'pat-outro')).rejects.toThrow(NotFoundException);
  });

  it('deve persistir returnPriority válida (URGENCIA) quando retorno for solicitado', async () => {
    const insertValuesSpy = jest.fn().mockResolvedValue(undefined);
    mockDb.insert.mockReturnValueOnce({ values: insertValuesSpy });
    mockDb.query.patients.findFirst.mockResolvedValueOnce({ id: 'pat-1', name: 'PACIENTE MODELO' });
    mockDb.query.medicalRecords.findFirst.mockResolvedValueOnce({
      id: 'rec-ret',
      patientId: 'pat-1',
      returnRequestedValue: 15,
      returnRequestedUnit: 'DIAS',
      returnPriority: 'URGENCIA',
    });

    const result = await service.create(
      'pat-1',
      'doc-1',
      {
        clinicalDataReviewed: 'true',
        observation: 'Retorno urgente para reavaliação.',
        returnRequestedValue: '15',
        returnRequestedUnit: 'DIAS',
        returnPriority: 'URGENCIA',
      },
      [],
    );

    expect(insertValuesSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        returnRequestedValue: 15,
        returnRequestedUnit: 'DIAS',
        returnPriority: 'URGENCIA',
      }),
    );
    expect(result.returnPriority).toBe('URGENCIA');
  });

  it('deve rejeitar returnPriority inválida com BadRequestException', async () => {
    mockDb.query.patients.findFirst.mockResolvedValueOnce({ id: 'pat-1', name: 'PACIENTE MODELO' });

    await expect(
      service.create(
        'pat-1',
        'doc-1',
        {
          clinicalDataReviewed: 'true',
          observation: 'Teste prioridade inválida',
          returnRequestedValue: '30',
          returnRequestedUnit: 'DIAS',
          returnPriority: 'INVALIDA',
        },
        [],
      ),
    ).rejects.toThrow(BadRequestException);
  });
});
