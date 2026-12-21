import { Test, TestingModule } from '@nestjs/testing';
import { BpaController } from './bpa.controller';
import { BpaService } from './bpa.service';
import { BpaPdfService } from './bpa-pdf.service';

describe('BpaController', () => {
  let controller: BpaController;
  let mockBpaService: {
    getRecords: jest.Mock;
    listUnits: jest.Mock;
    exportTxt: jest.Mock;
    createBatch: jest.Mock;
    listBatches: jest.Mock;
    getBatchById: jest.Mock;
    deleteBatch: jest.Mock;
    listRules: jest.Mock;
    createRule: jest.Mock;
  };
  let mockBpaPdfService: {
    generateBpaPdf: jest.Mock;
  };

  beforeEach(async () => {
    mockBpaService = {
      getRecords: jest.fn(),
      listUnits: jest.fn(),
      exportTxt: jest.fn(),
      createBatch: jest.fn(),
      listBatches: jest.fn(),
      getBatchById: jest.fn(),
      deleteBatch: jest.fn(),
      listRules: jest.fn(),
      createRule: jest.fn(),
    };
    mockBpaPdfService = {
      generateBpaPdf: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [BpaController],
      providers: [
        { provide: BpaService, useValue: mockBpaService },
        { provide: BpaPdfService, useValue: mockBpaPdfService },
      ],
    }).compile();

    controller = module.get<BpaController>(BpaController);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should delegate getRecords, listUnits, createBatch, listBatches, deleteBatch, listRules, createRule', async () => {
    const req = { user: { id: 'u1' } };
    mockBpaService.getRecords.mockResolvedValueOnce({ records: [], total: 0 });
    mockBpaService.listUnits.mockResolvedValueOnce([{ id: 'hc1' }]);
    mockBpaService.createBatch.mockResolvedValueOnce({ id: 'b1' });
    mockBpaService.listBatches.mockResolvedValueOnce([{ id: 'b1' }]);
    mockBpaService.deleteBatch.mockResolvedValueOnce({ success: true });
    mockBpaService.listRules.mockResolvedValueOnce([]);
    mockBpaService.createRule.mockResolvedValueOnce({ id: 'r1' });

    await expect(
      controller.getRecords(req, {
        competencia: '2026-12',
        unitId: 'hc1',
        doctorId: 'd1',
        patientIdType: 'CPF',
      } as any),
    ).resolves.toEqual({ records: [], total: 0 });
    expect(mockBpaService.getRecords).toHaveBeenCalledWith(req.user, '2026-12', 'hc1', 'd1', 'CPF');

    await expect(controller.listUnits(req)).resolves.toEqual([{ id: 'hc1' }]);
    await expect(controller.createBatch(req, { competencia: '2026-12' } as any)).resolves.toEqual({ id: 'b1' });
    await expect(controller.listBatches(req, '2026-12', 'hc1')).resolves.toEqual([{ id: 'b1' }]);
    await expect(controller.deleteBatch(req, 'b1')).resolves.toEqual({ success: true });
    await expect(controller.listRules()).resolves.toEqual([]);
    await expect(
      controller.createRule({ procedureCode: '0301010072', cboOverride: '225125' }),
    ).resolves.toEqual({ id: 'r1' });
  });

  it('should exportTxt and format filename', async () => {
    mockBpaService.exportTxt.mockResolvedValueOnce('01#BPA#...');
    const res = await controller.exportTxt(
      { user: { id: 'u1' } },
      { competencia: '2026-12', unitId: 'hc1', records: [{ id: '1' }] },
    );

    expect(res).toEqual({
      filename: 'BPA_I_202612_hc1.txt',
      fileContent: '01#BPA#...',
      totalRecords: 1,
    });
  });

  it('should exportPdf and stream buffer response', async () => {
    const pdfBuf = Buffer.from('%PDF-1.4');
    mockBpaPdfService.generateBpaPdf.mockResolvedValueOnce(pdfBuf);

    const res: any = {
      set: jest.fn(),
      end: jest.fn(),
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await controller.exportPdf(
      {
        competencia: '2026-12',
        unit: 'UBS CENTRO',
        records: [{ cnes: '2606712', nomeEstabelecimento: 'POLICLINICA' }],
      } as any,
      res,
    );

    expect(mockBpaPdfService.generateBpaPdf).toHaveBeenCalledWith(
      [{ cnes: '2606712', nomeEstabelecimento: 'POLICLINICA' }],
      '2026-12',
      { cnes: '2606712', name: 'POLICLINICA' },
    );
    expect(res.set).toHaveBeenCalledWith(
      expect.objectContaining({
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'attachment; filename="Formulario_BPA_I_202612.pdf"',
      }),
    );
    expect(res.end).toHaveBeenCalledWith(pdfBuf);
  });

  it('should return 500 when exportPdf fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    mockBpaPdfService.generateBpaPdf.mockRejectedValueOnce(new Error('pdf error'));

    const res: any = {
      set: jest.fn(),
      end: jest.fn(),
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    };

    await controller.exportPdf({ competencia: '2026-12', records: [] } as any, res);
    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ message: 'Erro ao gerar o PDF oficial do BPA-I.' });
  });

  it('should downloadBatch and set text headers', async () => {
    mockBpaService.getBatchById.mockResolvedValueOnce({
      competencia: '2026-12',
      healthCenter: { cnes: '2606712' },
      fileContent: 'TXT_CONTENT',
    });

    const res: any = {
      set: jest.fn(),
      send: jest.fn(),
    };

    await controller.downloadBatch({ user: { id: 'u1' } }, 'batch-1', res);

    expect(res.set).toHaveBeenCalledWith({
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="BPA_2026-12_2606712.txt"',
    });
    expect(res.send).toHaveBeenCalledWith('TXT_CONTENT');
  });
});
