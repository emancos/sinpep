import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { MedicationsController } from './medications.controller';
import { MedicationsService } from './medications.service';

describe('MedicationsController', () => {
  let controller: MedicationsController;
  let mockService: {
    findAll: jest.Mock;
    getStats: jest.Mock;
    search: jest.Mock;
    findById: jest.Mock;
    create: jest.Mock;
    update: jest.Mock;
    toggleActive: jest.Mock;
    delete: jest.Mock;
    importCsvFile: jest.Mock;
    syncLocalCsv: jest.Mock;
    importCmedJsonFile: jest.Mock;
    syncLocalCmed: jest.Mock;
  };

  beforeEach(async () => {
    mockService = {
      findAll: jest.fn(),
      getStats: jest.fn(),
      search: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      toggleActive: jest.fn(),
      delete: jest.fn(),
      importCsvFile: jest.fn(),
      syncLocalCsv: jest.fn(),
      importCmedJsonFile: jest.fn(),
      syncLocalCmed: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [MedicationsController],
      providers: [{ provide: MedicationsService, useValue: mockService }],
    }).compile();

    controller = module.get<MedicationsController>(MedicationsController);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should delegate CRUD, stats, and local sync endpoints', async () => {
    mockService.findAll.mockResolvedValueOnce({ data: [] });
    mockService.getStats.mockResolvedValueOnce({ total: 10 });
    mockService.findById.mockResolvedValueOnce({ id: 'm1' });
    mockService.create.mockResolvedValueOnce({ id: 'm2' });
    mockService.update.mockResolvedValueOnce({ id: 'm1' });
    mockService.toggleActive.mockResolvedValueOnce({ id: 'm1', isActive: false });
    mockService.delete.mockResolvedValueOnce({ success: true });
    mockService.syncLocalCsv.mockResolvedValueOnce({ success: true });
    mockService.syncLocalCmed.mockResolvedValueOnce({ success: true });

    await expect(controller.findAll({ page: 1 } as any)).resolves.toEqual({ data: [] });
    await expect(controller.getStats()).resolves.toEqual({ total: 10 });
    await expect(controller.findById('m1')).resolves.toEqual({ id: 'm1' });
    await expect(controller.create({ name: 'DIPIRONA' } as any)).resolves.toEqual({ id: 'm2' });
    await expect(controller.update('m1', { name: 'DIPIRONA 1G' } as any)).resolves.toEqual({ id: 'm1' });
    await expect(controller.toggleActive('m1')).resolves.toEqual({ id: 'm1', isActive: false });
    await expect(controller.delete('m1')).resolves.toEqual({ success: true });
    await expect(controller.syncLocalCsv()).resolves.toEqual({ success: true });
    await expect(controller.syncLocalCmed()).resolves.toEqual({ success: true });
  });

  it('should parse search query params with defaults and limit cap', async () => {
    mockService.search.mockResolvedValue([]);

    await controller.search(undefined as any);
    expect(mockService.search).toHaveBeenLastCalledWith('', true, 30);

    await controller.search('dipirona', 'false', '250');
    expect(mockService.search).toHaveBeenLastCalledWith('dipirona', false, 100);

    await controller.search('amox', 'true', 'abc');
    expect(mockService.search).toHaveBeenLastCalledWith('amox', true, 30);
  });

  describe('importCsv', () => {
    it('should throw BadRequestException when no file is uploaded', async () => {
      await expect(controller.importCsv(undefined as any)).rejects.toThrow(BadRequestException);
    });

    it('should call importCsvFile and remove temp file in finally', async () => {
      const tmpPath = path.join(os.tmpdir(), `med-ctrl-csv-${Date.now()}.csv`);
      fs.writeFileSync(tmpPath, 'a;b');
      mockService.importCsvFile.mockResolvedValueOnce({ success: true });

      const res = await controller.importCsv({ path: tmpPath } as Express.Multer.File);
      expect(res).toEqual({ success: true });
      expect(mockService.importCsvFile).toHaveBeenCalledWith(tmpPath);
      expect(fs.existsSync(tmpPath)).toBe(false);
    });

    it('should swallow cleanup errors when unlinking temp CSV fails', async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'med-ctrl-csv-dir-'));
      const errSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      mockService.importCsvFile.mockResolvedValueOnce({ success: true });

      try {
        await expect(
          controller.importCsv({ path: tmpDir } as Express.Multer.File),
        ).resolves.toEqual({ success: true });
        expect(errSpy).toHaveBeenCalled();
      } finally {
        fs.rmdirSync(tmpDir);
      }
    });
  });

  describe('importCmed', () => {
    it('should throw BadRequestException when no file is uploaded', async () => {
      await expect(controller.importCmed(undefined as any)).rejects.toThrow(BadRequestException);
    });

    it('should call importCmedJsonFile and remove temp file in finally', async () => {
      const tmpPath = path.join(os.tmpdir(), `med-ctrl-cmed-${Date.now()}.json`);
      fs.writeFileSync(tmpPath, '[]');
      mockService.importCmedJsonFile.mockResolvedValueOnce({ success: true });

      const res = await controller.importCmed({ path: tmpPath } as Express.Multer.File);
      expect(res).toEqual({ success: true });
      expect(mockService.importCmedJsonFile).toHaveBeenCalledWith(tmpPath);
      expect(fs.existsSync(tmpPath)).toBe(false);
    });

    it('should swallow cleanup errors when unlinking temp CMED fails', async () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'med-ctrl-cmed-dir-'));
      const errSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
      mockService.importCmedJsonFile.mockResolvedValueOnce({ success: true });

      try {
        await expect(
          controller.importCmed({ path: tmpDir } as Express.Multer.File),
        ).resolves.toEqual({ success: true });
        expect(errSpy).toHaveBeenCalled();
      } finally {
        fs.rmdirSync(tmpDir);
      }
    });
  });
});
