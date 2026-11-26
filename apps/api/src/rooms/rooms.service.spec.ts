import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { RoomsService } from './rooms.service';
import { EventsGateway } from '../events/events.gateway';

describe('RoomsService', () => {
  let service: RoomsService;
  let mockDb: any;
  let mockEventsGateway: any;

  beforeEach(async () => {
    mockDb = {
      query: {
        rooms: { findFirst: jest.fn(), findMany: jest.fn() },
        roomAllocations: { findFirst: jest.fn(), findMany: jest.fn() },
      },
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'alloc-1', roomId: 'room-1' }]),
        }),
      }),
      update: jest.fn().mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'alloc-1', roomId: 'room-2' }]),
          }),
        }),
      }),
    };

    mockEventsGateway = { server: { emit: jest.fn() } };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RoomsService,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
        { provide: EventsGateway, useValue: mockEventsGateway },
      ],
    }).compile();

    service = module.get<RoomsService>(RoomsService);
  });

  it('deve lançar NotFoundException ao buscar sala inexistente', async () => {
    mockDb.query.rooms.findFirst.mockResolvedValueOnce(null);
    await expect(service.findOne('room-404')).rejects.toThrow(NotFoundException);
  });

  it('deve bloquear alocação de sala inativa', async () => {
    mockDb.query.rooms.findFirst.mockResolvedValueOnce({
      id: 'room-1',
      name: 'Consultório 01',
      number: '01',
      isActive: false,
    });

    await expect(
      service.allocateRoom('room-1', 'CONSULTA EM DERMATOLOGIA', '2026-11-25'),
    ).rejects.toThrow(BadRequestException);
  });

  it('deve lançar ConflictException quando a sala já está ocupada por outra especialidade na mesma data', async () => {
    mockDb.query.rooms.findFirst.mockResolvedValueOnce({
      id: 'room-1',
      name: 'Consultório 01',
      number: '01',
      isActive: true,
    });
    mockDb.query.roomAllocations.findFirst.mockResolvedValueOnce({
      id: 'alloc-existing',
      roomId: 'room-1',
      specialtyName: 'CONSULTA EM CARDIOLOGIA',
      date: '2026-11-25',
    });

    await expect(
      service.allocateRoom('room-1', 'CONSULTA EM DERMATOLOGIA', '2026-11-25'),
    ).rejects.toThrow(ConflictException);
  });

  it('deve alocar sala livre com sucesso e emitir eventos room_allocated e queue_updated', async () => {
    mockDb.query.rooms.findFirst.mockResolvedValueOnce({
      id: 'room-1',
      name: 'Consultório 04',
      number: '04',
      isActive: true,
    });
    mockDb.query.roomAllocations.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    const res = await service.allocateRoom('room-1', 'CONSULTA EM DERMATOLOGIA', '2026-11-25', 'user-1');

    expect(res.room.number).toBe('04');
    expect(mockEventsGateway.server.emit).toHaveBeenCalledWith(
      'room_allocated',
      expect.objectContaining({ specialtyName: 'CONSULTA EM DERMATOLOGIA' }),
    );
    expect(mockEventsGateway.server.emit).toHaveBeenCalledWith(
      'queue_updated',
      expect.objectContaining({ type: 'ROOM_ALLOCATED' }),
    );
  });
});
