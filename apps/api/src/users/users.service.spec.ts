import { Test, TestingModule } from '@nestjs/testing';
import { UsersService } from './users.service';
import { DATABASE_CONNECTION } from '../database/database.module';

describe('UsersService', () => {
  let service: UsersService;
  let mockDb: any;
  let updateSetSpy: jest.Mock;

  beforeEach(async () => {
    updateSetSpy = jest.fn().mockReturnValue({
      where: jest.fn().mockResolvedValue(undefined),
    });

    mockDb = {
      query: {
        users: {
          findFirst: jest.fn(),
          findMany: jest.fn().mockResolvedValue([]),
        },
        userProfiles: { findFirst: jest.fn() },
        userHealthCenters: { findFirst: jest.fn() },
      },
      update: jest.fn().mockReturnValue({ set: updateSetSpy }),
      delete: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(undefined) }),
      insert: jest.fn().mockReturnValue({ values: jest.fn().mockResolvedValue(undefined) }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsersService,
        { provide: DATABASE_CONNECTION, useValue: mockDb },
      ],
    }).compile();

    service = module.get<UsersService>(UsersService);
  });

  it('findAll solicita exclusão explícita de passwordHash nas colunas do Drizzle', async () => {
    await service.findAll(false);

    expect(mockDb.query.users.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        columns: { passwordHash: false },
      }),
    );
  });

  it('incrementa tokenVersion ao atualizar a senha do usuário (revogação de sessões)', async () => {
    mockDb.query.users.findFirst.mockResolvedValueOnce({ id: 'u-1', name: 'Usuário Modelo' });

    await service.update('u-1', { password: 'NovaSenha123' });

    expect(updateSetSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        passwordHash: expect.any(String),
        tokenVersion: expect.anything(),
      }),
    );
  });

  it('incrementa tokenVersion ao desativar um usuário ativo em toggleActive', async () => {
    mockDb.query.users.findFirst
      .mockResolvedValueOnce({ id: 'u-1', isActive: true })
      .mockResolvedValueOnce({ id: 'u-1', isActive: false });

    await service.toggleActive('u-1');

    expect(updateSetSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        isActive: false,
        tokenVersion: expect.anything(),
      }),
    );
  });
});
