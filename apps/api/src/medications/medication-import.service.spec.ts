import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { MedicationImportService } from './medication-import.service';

describe('MedicationImportService', () => {
  let service: MedicationImportService;
  let mockDb: { execute: jest.Mock };
  let tempFiles: string[] = [];

  const createTempFile = (content: string, ext = '.json', encoding: BufferEncoding = 'utf-8') => {
    const filePath = path.join(
      os.tmpdir(),
      `med-import-test-${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`,
    );
    fs.writeFileSync(filePath, content, encoding);
    tempFiles.push(filePath);
    return filePath;
  };

  beforeEach(async () => {
    mockDb = {
      execute: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MedicationImportService,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
      ],
    }).compile();

    service = module.get<MedicationImportService>(MedicationImportService);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    for (const f of tempFiles) {
      if (fs.existsSync(f)) {
        fs.unlinkSync(f);
      }
    }
    tempFiles = [];
  });

  describe('importCmedJsonFile', () => {
    it('should throw BadRequestException if file does not exist', async () => {
      await expect(service.importCmedJsonFile('/non-existent/cmed.json')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw BadRequestException for invalid JSON', async () => {
      const filePath = createTempFile('{ invalid json');
      await expect(service.importCmedJsonFile(filePath)).rejects.toThrow(BadRequestException);
    });

    it('should throw BadRequestException when JSON has no items', async () => {
      const filePath = createTempFile(JSON.stringify({ other: [] }));
      await expect(service.importCmedJsonFile(filePath)).rejects.toThrow(BadRequestException);
    });

    it('should import CMED JSON array, upsert labs, substances, medications and junctions', async () => {
      const items = [
        {
          produto: 'DIPIRONA',
          substancia: 'DIPIRONA SÓDICA;DIPIRONA SÓDICA;CAFEÍNA',
          apresentacao: '500 MG COM CT BL AL PLAS INC X 10',
          codGgrem: '5001001001',
          registro: '1000100010011',
          ean: '7891234567890',
          cnpj: '11.222.333/0001-44',
          laboratorio: 'LAB EXISTENTE',
          tipoDeProdutoStatusDoProduto: 'Genérico',
          tarja: 'Venda Sob Prescrição Médica',
          comercializacaoUltimoPeriodo: 'Sim',
          restricaoHospitalar: 'Não',
          classeTerapeutica: 'N02B - ANALGESICOS',
        },
        {
          produto: 'AMOXICILINA',
          substancia: 'AMOXICILINA',
          apresentacao: '500 MG CAP DURA',
          codGgrem: '5002002002',
          cnpj: '99.888.777/0001-66',
          laboratorio: 'LAB NOVO',
          comercializacaoUltimoPeriodo: 'Não',
        },
        {
          // Invalid item (missing produto/codGgrem) -> parseCmedRecord returns null
          produto: '',
        },
      ];
      const filePath = createTempFile(JSON.stringify(items));

      mockDb.execute
        // existing labs
        .mockResolvedValueOnce({ rows: [{ id: 'lab-1', cnpj: '11.222.333/0001-44' }] })
        // insert new lab
        .mockResolvedValueOnce({ rows: [{ id: 'lab-2' }] })
        // existing substances
        .mockResolvedValueOnce({ rows: [{ id: 'sub-1', name: 'DIPIRONA SÓDICA' }] })
        // insert new substance (CAFEÍNA)
        .mockResolvedValueOnce({ rows: [{ id: 'sub-2' }] })
        // insert new substance (AMOXICILINA)
        .mockResolvedValueOnce({ rows: [{ id: 'sub-3' }] })
        // upsert medications batch (return only 1st ggremCode to also exercise !medId branch)
        .mockResolvedValueOnce({
          rows: [{ id: 'med-1', ggrem_code: '5001001001' }],
        })
        // upsert medication_substances
        .mockResolvedValueOnce({ rows: [] });

      const result = await service.importCmedJsonFile(filePath);

      expect(result).toMatchObject({
        success: true,
        totalRead: 3,
        totalProcessed: 2,
        totalActive: 2,
        totalWithDosage: 2,
        totalCommercialized: 1,
        laboratoriesCount: 2,
        substancesCount: 3,
      });
      expect(mockDb.execute).toHaveBeenCalledTimes(7);
    });

    it('should accept { data: [...] } and { content: [...] } wrapper formats', async () => {
      const validItem = {
        produto: 'PARACETAMOL',
        substancia: 'PARACETAMOL',
        apresentacao: '750 MG COM',
        codGgrem: '5003003003',
      };

      const dataPath = createTempFile(JSON.stringify({ data: [validItem] }));
      mockDb.execute
        .mockResolvedValueOnce({ rows: [] }) // existing labs
        .mockResolvedValueOnce({ rows: [{ id: 'sub-p', name: 'PARACETAMOL' }] }) // existing subs
        .mockResolvedValueOnce({ rows: [] }); // upsert meds (no medId returned -> relFragments empty)

      const res1 = await service.importCmedJsonFile(dataPath);
      expect(res1.totalProcessed).toBe(1);

      const contentPath = createTempFile(JSON.stringify({ content: [validItem] }));
      mockDb.execute
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 'sub-p', name: 'PARACETAMOL' }] })
        .mockResolvedValueOnce({ rows: [{ id: 'med-p', ggrem_code: '5003003003' }] })
        .mockResolvedValueOnce({ rows: [] });

      const res2 = await service.importCmedJsonFile(contentPath);
      expect(res2.totalProcessed).toBe(1);
    });
  });

  describe('syncLocalCmed', () => {
    const originalEnv = process.env.CMED_JSON_PATH;

    afterEach(() => {
      if (originalEnv === undefined) {
        delete process.env.CMED_JSON_PATH;
      } else {
        process.env.CMED_JSON_PATH = originalEnv;
      }
    });

    it('should import from CMED_JSON_PATH when file exists', async () => {
      const filePath = createTempFile('[]');
      process.env.CMED_JSON_PATH = filePath;
      const spy = jest.spyOn(service, 'importCmedJsonFile').mockResolvedValueOnce({ success: true } as any);

      const res = await service.syncLocalCmed();
      expect(res).toEqual({ success: true });
      expect(spy).toHaveBeenCalledWith(filePath);
    });

    it('should throw BadRequestException when no local CMED file exists', async () => {
      delete process.env.CMED_JSON_PATH;
      jest.spyOn(process, 'cwd').mockReturnValue('/non-existent-cmed-dir');

      await expect(service.syncLocalCmed()).rejects.toThrow(BadRequestException);
    });
  });

  describe('importCsvFile', () => {
    const buildCsvRow = (overrides: Record<number, string>) => {
      const cols = new Array(42).fill('');
      for (const [idx, val] of Object.entries(overrides)) {
        cols[Number(idx)] = val;
      }
      return cols.join(';');
    };

    it('should throw BadRequestException when CSV file does not exist', async () => {
      await expect(service.importCsvFile('/non-existent/file.csv')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should parse CSV stream with multiline quotes, dosage fallbacks, labs, substances and batches', async () => {
      const header = new Array(42).fill('COL').join(';');
      // Row 1: dosage from complement, existing lab, new substance
      const row1 = buildCsvRow({
        0: 'PROC-001',
        2: 'LAB EXISTENTE',
        5: '11111111000111',
        6: 'DIPIRONA',
        8: 'REG-001',
        16: 'Genérico',
        17: 'NOVALGINA',
        29: 'N02BB02',
        30: 'SUB-01',
        34: 'Sem Tarja',
        37: '500 mg COMPRIMIDO',
        40: 'DIPIRONA, CAFEINA',
        41: 'Ativo',
      });
      // Row 2: dosage from product name, new lab, multiline quoted complement
      const row2 = buildCsvRow({
        2: 'LAB NOVO',
        5: '22222222000122',
        6: 'PARACETAMOL 750 mg',
        37: '"LINHA 1\nLINHA 2"',
        40: 'PARACETAMOL',
        41: 'Inativo',
      });
      // Row 3: dosage from notifiedProduct (col 20)
      const row3 = buildCsvRow({
        6: 'PRODUTO NOTIFICADO',
        20: 'SOLUCAO 10 ml',
        40: 'AGUA',
        41: '',
      });
      // Row 4: dosage from referenceMedicine (col 17)
      const row4 = buildCsvRow({
        6: 'PRODUTO REF',
        17: 'REFERENCIA 25 mcg',
        40: 'SUBREF',
        41: 'Ativo',
      });
      // Row 5: no dosage, short complement (<= 40 chars)
      const row5 = buildCsvRow({
        6: 'SEM DOSAGEM CURTO',
        37: 'FRASCO GOTAS',
        40: 'GUACO',
      });
      // Row 6: no dosage, long complement (> 40 chars)
      const row6 = buildCsvRow({
        6: 'SEM DOSAGEM LONGO',
        37: 'COMPLEMENTO MUITO LONGO QUE ULTRAPASSA QUARENTA CARACTERES COM FOLGA',
        40: 'GUACO',
      });
      // Row 7: empty product name -> skipped
      const row7 = buildCsvRow({
        6: '',
      });

      const csvContent = [header, row1, row2, row3, row4, row5, row6, row7].join('\n');
      const filePath = createTempFile(csvContent, '.csv', 'latin1');

      mockDb.execute
        // existing labs
        .mockResolvedValueOnce({ rows: [{ id: 'lab-exist', cnpj: '11111111000111' }] })
        // insert new lab
        .mockResolvedValueOnce({ rows: [] })
        // existing substances
        .mockResolvedValueOnce({ rows: [{ id: 'sub-exist', name: 'dipirona' }] })
        // insert remaining new substances + truncate + flushBatch (meds + junctions)
        .mockResolvedValue({ rows: [] });

      const result = await service.importCsvFile(filePath);

      expect(result).toMatchObject({
        success: true,
        totalProcessed: 6,
        totalActive: 5,
        totalWithDosage: 4,
        laboratoriesCount: 2,
      });
      expect(result.substancesCount).toBeGreaterThanOrEqual(5);
    });
  });

  describe('syncLocalCsv', () => {
    it('should delegate to importCsvFile with default path', async () => {
      const spy = jest.spyOn(service, 'importCsvFile').mockResolvedValueOnce({ success: true } as any);
      const res = await service.syncLocalCsv();
      expect(res).toEqual({ success: true });
      expect(spy).toHaveBeenCalledWith(expect.stringContaining('DADOS_ABERTOS_MEDICAMENTOS.csv'));
    });
  });
});
