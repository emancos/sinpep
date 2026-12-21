import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { OciAttachmentService } from './oci-attachment.service';

describe('OciAttachmentService', () => {
  const createMockDb = (selectResponses: any[][] = [], insertReturning: any[] = []) => {
    let callIdx = 0;
    const makeSelectChain = () => {
      const response = selectResponses[callIdx++] ?? [];
      const chain: any = {
        from: jest.fn(() => chain),
        where: jest.fn(() => chain),
        limit: jest.fn(() => Promise.resolve(response)),
        then: (resolve: any) => resolve(response),
      };
      return chain;
    };

    const insertChain: any = {
      values: jest.fn(() => insertChain),
      returning: jest.fn(() => Promise.resolve(insertReturning)),
    };

    const deleteChain: any = {
      where: jest.fn(() => Promise.resolve([])),
    };

    return {
      select: jest.fn(() => makeSelectChain()),
      insert: jest.fn(() => insertChain),
      delete: jest.fn(() => deleteChain),
      _insertChain: insertChain,
      _deleteChain: deleteChain,
    };
  };

  const makeFile = (overrides: Partial<Express.Multer.File> = {}): Express.Multer.File =>
    ({
      originalname: 'laudo.pdf',
      mimetype: 'application/pdf',
      size: 1024,
      buffer: Buffer.from('pdf-content'),
      ...overrides,
    }) as Express.Multer.File;

  describe('uploadEpisodeAttachment', () => {
    it('should throw when no file is provided', async () => {
      const db = createMockDb();
      const service = new OciAttachmentService(db as any, {} as any);

      await expect(
        service.uploadEpisodeAttachment({ id: 'u1' } as any, 'ep1', null as any, {}),
      ).rejects.toThrow(BadRequestException);
    });

    it('should throw when mime type is not supported', async () => {
      const db = createMockDb();
      const service = new OciAttachmentService(db as any, {} as any);

      await expect(
        service.uploadEpisodeAttachment(
          { id: 'u1' } as any,
          'ep1',
          makeFile({ mimetype: 'application/zip' }),
          {},
        ),
      ).rejects.toThrow(/Tipo de arquivo não suportado/i);
    });

    it('should throw when file exceeds 15 MB', async () => {
      const db = createMockDb();
      const service = new OciAttachmentService(db as any, {} as any);

      await expect(
        service.uploadEpisodeAttachment(
          { id: 'u1' } as any,
          'ep1',
          makeFile({ size: 16 * 1024 * 1024 }),
          {},
        ),
      ).rejects.toThrow(/15 MB/i);
    });

    it('should throw NotFoundException when episode does not exist', async () => {
      const db = createMockDb([[]]);
      const service = new OciAttachmentService(db as any, {} as any);

      await expect(
        service.uploadEpisodeAttachment({ id: 'u1' } as any, 'ep-missing', makeFile(), {}),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when episode is locked', async () => {
      const db = createMockDb([[{ id: 'ep1', status: 'FATURADA', patientId: 'p1' }]]);
      const service = new OciAttachmentService(db as any, {} as any);

      await expect(
        service.uploadEpisodeAttachment({ id: 'u1' } as any, 'ep1', makeFile(), {}),
      ).rejects.toThrow(/Não é possível anexar arquivos/i);
    });

    it('should throw BadRequestException when storageService is unavailable', async () => {
      const db = createMockDb([[{ id: 'ep1', status: 'EM_EXECUCAO', patientId: 'p1' }]]);
      const service = new OciAttachmentService(db as any, undefined);

      await expect(
        service.uploadEpisodeAttachment({ id: 'u1' } as any, 'ep1', makeFile(), {}),
      ).rejects.toThrow(/Serviço de armazenamento indisponível/i);
    });

    it('should upload file and persist attachment metadata', async () => {
      const created = { id: 'att-1', episodeId: 'ep1', fileName: 'laudo.pdf', storageKey: 's3/key' };
      const db = createMockDb([[{ id: 'ep1', status: 'AUTORIZADA', patientId: 'p1' }]], [created]);
      const storageService = {
        uploadFile: jest.fn().mockResolvedValue('s3/key'),
      };
      const service = new OciAttachmentService(db as any, storageService as any);

      const res = await service.uploadEpisodeAttachment(
        { id: 'u1' } as any,
        'ep1',
        makeFile({ mimetype: 'image/png', originalname: 'exame.png' }),
        { category: 'LAUDO_EXAME', description: '  Raio-X joelho  ' },
      );

      expect(storageService.uploadFile).toHaveBeenCalledWith(expect.anything(), 'p1');
      expect(db._insertChain.values).toHaveBeenCalledWith(
        expect.objectContaining({
          episodeId: 'ep1',
          fileName: 'exame.png',
          storageKey: 's3/key',
          category: 'LAUDO_EXAME',
          description: 'Raio-X joelho',
          uploadedByUserId: 'u1',
        }),
      );
      expect(res).toEqual(created);
    });
  });

  describe('getEpisodeAttachmentFile', () => {
    it('should throw NotFoundException when attachment is not found', async () => {
      const db = createMockDb([[]]);
      const service = new OciAttachmentService(db as any, {} as any);

      await expect(service.getEpisodeAttachmentFile('ep1', 'att-x')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('should throw BadRequestException when storageService is unavailable', async () => {
      const db = createMockDb([[{ id: 'att-1', storageKey: 's3/key' }]]);
      const service = new OciAttachmentService(db as any, undefined);

      await expect(service.getEpisodeAttachmentFile('ep1', 'att-1')).rejects.toThrow(
        /Serviço de armazenamento indisponível/i,
      );
    });

    it('should return stream, mimeType, and fileName', async () => {
      const mockStream = { pipe: jest.fn() };
      const db = createMockDb([
        [{ id: 'att-1', storageKey: 's3/key', mimeType: 'application/pdf', fileName: 'laudo.pdf' }],
      ]);
      const storageService = {
        getFileStream: jest.fn().mockResolvedValue({
          stream: mockStream,
          mimeType: 'application/octet-stream',
          name: 'fallback.bin',
        }),
      };
      const service = new OciAttachmentService(db as any, storageService as any);

      const res = await service.getEpisodeAttachmentFile('ep1', 'att-1');

      expect(storageService.getFileStream).toHaveBeenCalledWith('s3/key');
      expect(res).toEqual({
        stream: mockStream,
        mimeType: 'application/pdf',
        fileName: 'laudo.pdf',
      });
    });
  });

  describe('deleteEpisodeAttachment', () => {
    it('should throw NotFoundException when episode does not exist', async () => {
      const db = createMockDb([[]]);
      const service = new OciAttachmentService(db as any);

      await expect(
        service.deleteEpisodeAttachment({ id: 'u1' } as any, 'ep1', 'att-1'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException when episode is locked', async () => {
      const db = createMockDb([[{ id: 'ep1', status: 'CANCELADA' }]]);
      const service = new OciAttachmentService(db as any);

      await expect(
        service.deleteEpisodeAttachment({ id: 'u1' } as any, 'ep1', 'att-1'),
      ).rejects.toThrow(/Não é possível excluir anexos/i);
    });

    it('should throw NotFoundException when attachment does not exist', async () => {
      const db = createMockDb([[{ id: 'ep1', status: 'EM_EXECUCAO' }], []]);
      const service = new OciAttachmentService(db as any);

      await expect(
        service.deleteEpisodeAttachment({ id: 'u1' } as any, 'ep1', 'att-missing'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException when non-owner without management role tries to delete', async () => {
      const db = createMockDb([
        [{ id: 'ep1', status: 'EM_EXECUCAO' }],
        [{ id: 'att-1', uploadedByUserId: 'other-user' }],
      ]);
      const service = new OciAttachmentService(db as any);

      await expect(
        service.deleteEpisodeAttachment(
          { id: 'u1', activeProfileName: 'Recepcionista' } as any,
          'ep1',
          'att-1',
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should allow owner to delete attachment', async () => {
      const db = createMockDb([
        [{ id: 'ep1', status: 'EM_EXECUCAO' }],
        [{ id: 'att-1', uploadedByUserId: 'u1' }],
      ]);
      const service = new OciAttachmentService(db as any);

      const res = await service.deleteEpisodeAttachment(
        { id: 'u1', activeProfileName: 'Recepcionista' } as any,
        'ep1',
        'att-1',
      );

      expect(db.delete).toHaveBeenCalledTimes(1);
      expect(res).toEqual({ deleted: true, id: 'att-1' });
    });

    it('should allow Regulador to delete another user attachment', async () => {
      const db = createMockDb([
        [{ id: 'ep1', status: 'AUTORIZADA' }],
        [{ id: 'att-1', uploadedByUserId: 'other-user' }],
      ]);
      const service = new OciAttachmentService(db as any);

      const res = await service.deleteEpisodeAttachment(
        { id: 'u2', activeProfileName: 'Regulador (Central de Regulação)' } as any,
        'ep1',
        'att-1',
      );

      expect(res).toEqual({ deleted: true, id: 'att-1' });
    });
  });
});
