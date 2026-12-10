import { Test, TestingModule } from '@nestjs/testing';
import { ServiceUnavailableException } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DATABASE_CONNECTION } from './database/database.constants';
import { StorageService } from './storage/storage.service';

describe('AppController', () => {
  let appController: AppController;
  let mockDb: { execute: jest.Mock };
  let mockStorage: { getActiveDriver: jest.Mock };

  beforeEach(async () => {
    mockDb = { execute: jest.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }) };
    mockStorage = { getActiveDriver: jest.fn().mockReturnValue('s3') };

    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        { provide: DATABASE_CONNECTION, useValue: mockDb },
        { provide: StorageService, useValue: mockStorage },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  describe('root', () => {
    it('should return "Hello World!"', () => {
      expect(appController.getHello()).toBe('Hello World!');
    });
  });

  describe('health', () => {
    it('should return status ok with database up and active storage driver', async () => {
      const res = await appController.getHealth();
      expect(res).toEqual(
        expect.objectContaining({
          status: 'ok',
          database: 'up',
          storage: 's3',
        }),
      );
      expect(mockDb.execute).toHaveBeenCalledTimes(1);
    });

    it('should throw ServiceUnavailableException when database ping fails', async () => {
      mockDb.execute.mockRejectedValueOnce(new Error('connection refused'));
      await expect(appController.getHealth()).rejects.toThrow(ServiceUnavailableException);
    });
  });
});
