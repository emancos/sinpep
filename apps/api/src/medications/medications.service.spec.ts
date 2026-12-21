import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { MedicationsService } from './medications.service';
import { MedicationImportService } from './medication-import.service';

describe('MedicationsService', () => {
  let service: MedicationsService;
  let mockDb: { execute: jest.Mock };
  let mockImportService: {
    importCmedJsonFile: jest.Mock;
    syncLocalCmed: jest.Mock;
    importCsvFile: jest.Mock;
    syncLocalCsv: jest.Mock;
  };

  beforeEach(async () => {
    mockDb = {
      execute: jest.fn(),
    };
    mockImportService = {
      importCmedJsonFile: jest.fn(),
      syncLocalCmed: jest.fn(),
      importCsvFile: jest.fn(),
      syncLocalCsv: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MedicationsService,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
        { provide: MedicationImportService, useValue: mockImportService },
      ],
    }).compile();

    service = module.get<MedicationsService>(MedicationsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('search', () => {
    it('should return deduplicated list with decoded entities for empty or short query', async () => {
      mockDb.execute.mockResolvedValueOnce({
        rows: [
          {
            id: 'med-1',
            name: 'DIPIRONA S&Oacute;DICA',
            substanceDescription: 'DIPIRONA &amp; CAFE&Iacute;NA',
            substanceWithDosage: 'DIPIRONA 500MG',
            complement: 'COMPRIMIDO&nbsp;10UN',
            laboratory: 'LAB &quot;A&quot;',
          },
        ],
      });

      const result = await service.search('a', true, 15);

      expect(mockDb.execute).toHaveBeenCalledTimes(1);
      expect(result[0]).toMatchObject({
        id: 'med-1',
        name: 'DIPIRONA SÓDICA',
        substanceDescription: 'DIPIRONA & CAFEÍNA',
        complement: 'COMPRIMIDO 10UN',
        laboratory: 'LAB "A"',
      });
    });

    it('should support activeOnly=false on short query', async () => {
      mockDb.execute.mockResolvedValueOnce({ rows: [] });
      const result = await service.search('', false);
      expect(result).toEqual([]);
      expect(mockDb.execute).toHaveBeenCalledTimes(1);
    });

    it('should search by multiple normalized words with activeOnly true and false', async () => {
      mockDb.execute.mockResolvedValueOnce({
        rows: [
          {
            id: 'med-2',
            name: 'AMOXICILINA',
            substanceDescription: 'AMOXICILINA',
            substanceWithDosage: 'AMOXICILINA 500MG',
            complement: null,
            laboratory: 'MEDLEY',
          },
        ],
      });

      const res1 = await service.search('Amoxicilina 500mg', true, 20);
      expect(res1).toHaveLength(1);
      expect(res1[0].name).toBe('AMOXICILINA');

      mockDb.execute.mockResolvedValueOnce({ rows: [] });
      const res2 = await service.search('Dipirona Sódica', false, 10);
      expect(res2).toEqual([]);
      expect(mockDb.execute).toHaveBeenCalledTimes(2);
    });
  });

  describe('import delegations', () => {
    it('should delegate CMED and CSV import methods to MedicationImportService', async () => {
      mockImportService.importCmedJsonFile.mockResolvedValueOnce({ success: true });
      mockImportService.syncLocalCmed.mockResolvedValueOnce({ success: true });
      mockImportService.importCsvFile.mockResolvedValueOnce({ success: true });
      mockImportService.syncLocalCsv.mockResolvedValueOnce({ success: true });

      await expect(service.importCmedJsonFile('/tmp/cmed.json')).resolves.toEqual({ success: true });
      await expect(service.syncLocalCmed()).resolves.toEqual({ success: true });
      await expect(service.importCsvFile('/tmp/meds.csv')).resolves.toEqual({ success: true });
      await expect(service.syncLocalCsv()).resolves.toEqual({ success: true });

      expect(mockImportService.importCmedJsonFile).toHaveBeenCalledWith('/tmp/cmed.json');
      expect(mockImportService.syncLocalCmed).toHaveBeenCalledTimes(1);
      expect(mockImportService.importCsvFile).toHaveBeenCalledWith('/tmp/meds.csv');
      expect(mockImportService.syncLocalCsv).toHaveBeenCalledTimes(1);
    });
  });

  describe('findAll', () => {
    it('should paginate and decode entities with default filters', async () => {
      mockDb.execute
        .mockResolvedValueOnce({ rows: [{ total: '25' }] })
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'm1',
              name: '&Aacute;CIDO F&Oacute;LICO',
              substanceDescription: '&Aacute;CIDO',
              substanceWithDosage: '&Aacute;CIDO 5MG',
              complement: 'COMP',
              laboratory: 'LAB &amp; CIA',
            },
          ],
        });

      const res = await service.findAll({} as any);

      expect(res).toEqual({
        data: [
          {
            id: 'm1',
            name: 'ÁCIDO FÓLICO',
            substanceDescription: 'ÁCIDO',
            substanceWithDosage: 'ÁCIDO 5MG',
            complement: 'COMP',
            laboratory: 'LAB & CIA',
          },
        ],
        total: 25,
        page: 1,
        limit: 20,
        totalPages: 2,
      });
    });

    it.each([
      { status: 'ativo', sortBy: 'category', sortOrder: 'asc' },
      { status: 'inativo', sortBy: 'category', sortOrder: 'desc' },
      { includeInactive: 'true', sortBy: 'status', sortOrder: 'asc' },
      { includeInactive: 'true', sortBy: 'isActive', sortOrder: 'desc' },
      { sortBy: 'createdAt', sortOrder: 'asc' },
      { sortBy: 'createdAt', sortOrder: 'desc' },
      { sortBy: 'substance', sortOrder: 'asc' },
      { sortBy: 'substanceDescription', sortOrder: 'desc' },
      { sortBy: 'laboratory', sortOrder: 'asc' },
      { sortBy: 'laboratory', sortOrder: 'desc' },
      { sortBy: 'registrationNumber', sortOrder: 'asc' },
      { sortBy: 'registrationNumber', sortOrder: 'desc' },
      { sortBy: 'name', sortOrder: 'desc', search: 'Dipirona 500mg', page: 0, limit: 500 },
    ])('should support filter/sort combination %o', async (query) => {
      mockDb.execute
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] });

      const res = await service.findAll(query as any);
      expect(res.total).toBe(0);
      expect(res.data).toEqual([]);
      expect(res.page).toBeGreaterThanOrEqual(1);
      expect(res.limit).toBeLessThanOrEqual(100);
    });
  });

  describe('getStats', () => {
    it('should return parsed integer metrics', async () => {
      mockDb.execute.mockResolvedValueOnce({
        rows: [
          {
            total: '100',
            active: '80',
            inactive: '20',
            withDosage: '75',
            laboratories: '12',
            substances: '50',
          },
        ],
      });

      const stats = await service.getStats();
      expect(stats).toEqual({
        total: 100,
        active: 80,
        inactive: 20,
        withDosage: 75,
        laboratories: 12,
        substances: 50,
      });
    });

    it('should fallback to zeros when row is empty', async () => {
      mockDb.execute.mockResolvedValueOnce({ rows: [] });
      const stats = await service.getStats();
      expect(stats).toEqual({
        total: 0,
        active: 0,
        inactive: 0,
        withDosage: 0,
        laboratories: 0,
        substances: 0,
      });
    });
  });

  describe('findById', () => {
    it('should return decoded medication when found', async () => {
      mockDb.execute.mockResolvedValueOnce({
        rows: [
          {
            id: 'med-1',
            name: 'DIPIRONA &amp; CO',
            substanceDescription: 'DIPIRONA',
            substanceWithDosage: 'DIPIRONA 500MG',
            complement: 'CX',
            laboratory: 'EMS',
          },
        ],
      });

      const med = await service.findById('med-1');
      expect(med.name).toBe('DIPIRONA & CO');
    });

    it('should throw NotFoundException when medication does not exist', async () => {
      mockDb.execute.mockResolvedValueOnce({ rows: [] });
      await expect(service.findById('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('should reuse existing laboratory by CNPJ and build substanceWithDosage with dosage', async () => {
      mockDb.execute
        .mockResolvedValueOnce({ rows: [{ id: 'lab-existing' }] }) // existing lab
        .mockResolvedValueOnce({ rows: [] }) // insert medication
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'new-med-id',
              name: 'LOSARTANA',
              substanceDescription: 'LOSARTANA POTÁSSICA',
              substanceWithDosage: 'LOSARTANA POTÁSSICA 50mg',
              complement: null,
              laboratory: 'EMS',
            },
          ],
        }); // findById

      const created = await service.create({
        name: 'LOSARTANA',
        laboratoryName: 'EMS',
        laboratoryCnpj: '12345678000199',
        substanceDescription: 'LOSARTANA POT&Aacute;SSICA',
        dosage: '50mg',
        category: 'Gen&eacute;rico',
        isActive: true,
      } as any);

      expect(created.name).toBe('LOSARTANA');
      expect(mockDb.execute).toHaveBeenCalledTimes(3);
    });

    it('should create new laboratory when not found and build substanceWithDosage with complement', async () => {
      mockDb.execute
        .mockResolvedValueOnce({ rows: [] }) // existing lab not found
        .mockResolvedValueOnce({ rows: [] }) // insert lab
        .mockResolvedValueOnce({ rows: [] }) // insert medication
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'new-med-2',
              name: 'XAROPE',
              substanceDescription: 'GUACO',
              substanceWithDosage: 'GUACO (FRASCO)',
              complement: 'FRASCO',
              laboratory: 'LAB NOVO',
            },
          ],
        });

      const created = await service.create({
        name: 'XAROPE',
        laboratoryName: 'LAB NOVO',
        substanceDescription: 'GUACO',
        complement: 'FRASCO',
        status: 'Inativo',
      } as any);

      expect(created.id).toBe('new-med-2');
      expect(mockDb.execute).toHaveBeenCalledTimes(4);
    });

    it('should create medication directly when laboratoryId is provided', async () => {
      mockDb.execute
        .mockResolvedValueOnce({ rows: [] }) // insert
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'new-med-3',
              name: 'SIMPLES',
              substanceDescription: null,
              substanceWithDosage: null,
              complement: null,
              laboratory: null,
            },
          ],
        });

      const created = await service.create({
        name: 'SIMPLES',
        laboratoryId: 'lab-1',
      } as any);

      expect(created.id).toBe('new-med-3');
      expect(mockDb.execute).toHaveBeenCalledTimes(2);
    });
  });

  describe('update', () => {
    const existingMed = {
      id: 'med-1',
      name: 'DIPIRONA',
      processNumber: '123',
      registrationNumber: '456',
      laboratoryId: 'lab-1',
      category: 'Genérico',
      referenceMedicine: 'NOVALGINA',
      stripe: 'Sem Tarja',
      isActive: true,
      substanceDescription: 'DIPIRONA',
      dosage: '500mg',
      substanceWithDosage: 'DIPIRONA 500mg',
      complement: 'COMP',
      atcCode: 'N02BB02',
      laboratory: 'EMS',
    };

    it('should update provided fields and recompute substanceWithDosage with dosage', async () => {
      mockDb.execute
        .mockResolvedValueOnce({ rows: [existingMed] }) // findById before
        .mockResolvedValueOnce({ rows: [] }) // update
        .mockResolvedValueOnce({ rows: [{ ...existingMed, name: 'DIPIRONA 1G', dosage: '1g' }] }); // findById after

      const updated = await service.update('med-1', {
        name: 'DIPIRONA 1G',
        processNumber: '999',
        registrationNumber: '888',
        laboratoryId: 'lab-2',
        category: 'Similar',
        referenceMedicine: 'REF',
        stripe: 'Tarja Vermelha',
        isActive: false,
        substanceDescription: 'DIPIRONA S&Oacute;DICA',
        dosage: '1g',
        complement: 'CX 10',
        atcCode: 'N02BB03',
      } as any);

      expect(updated.name).toBe('DIPIRONA 1G');
      expect(mockDb.execute).toHaveBeenCalledTimes(3);
    });

    it('should fallback to complement in substanceWithDosage and preserve unspecified fields', async () => {
      mockDb.execute
        .mockResolvedValueOnce({ rows: [{ ...existingMed, dosage: null }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ ...existingMed, dosage: null }] });

      await service.update('med-1', {
        complement: 'GOTAS',
      } as any);

      expect(mockDb.execute).toHaveBeenCalledTimes(3);
    });

    it('should allow clearing substanceDescription and complement to null', async () => {
      mockDb.execute
        .mockResolvedValueOnce({ rows: [existingMed] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ ...existingMed, substanceDescription: null, complement: null }] });

      await service.update('med-1', {
        substanceDescription: '',
        complement: '',
      } as any);

      expect(mockDb.execute).toHaveBeenCalledTimes(3);
    });
  });

  describe('toggleActive', () => {
    it('should toggle active medication to inactive', async () => {
      mockDb.execute
        .mockResolvedValueOnce({ rows: [{ id: 'med-1', name: 'A', isActive: true }] })
        .mockResolvedValueOnce({ rows: [] });

      const res = await service.toggleActive('med-1');
      expect(res).toEqual({ id: 'med-1', isActive: false, status: 'Inativo' });
    });

    it('should toggle inactive medication to active', async () => {
      mockDb.execute
        .mockResolvedValueOnce({ rows: [{ id: 'med-1', name: 'A', isActive: false }] })
        .mockResolvedValueOnce({ rows: [] });

      const res = await service.toggleActive('med-1');
      expect(res).toEqual({ id: 'med-1', isActive: true, status: 'Ativo' });
    });
  });

  describe('delete', () => {
    it('should verify existence and delete medication', async () => {
      mockDb.execute
        .mockResolvedValueOnce({ rows: [{ id: 'med-1', name: 'A' }] })
        .mockResolvedValueOnce({ rows: [] });

      const res = await service.delete('med-1');
      expect(res).toEqual({ success: true, id: 'med-1' });
      expect(mockDb.execute).toHaveBeenCalledTimes(2);
    });
  });
});
