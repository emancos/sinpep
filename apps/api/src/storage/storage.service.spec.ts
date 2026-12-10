import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { Readable } from 'stream';
import { StorageService } from './storage.service';
import { PatientsService } from '../patients/patients.service';

describe('StorageService (S3 Primário + Fallback Google Drive)', () => {
  const originalEnv = { ...process.env };
  let service: StorageService;
  let mockS3Send: jest.Mock;

  beforeEach(async () => {
    process.env.S3_SERVER_URL = 'https://s3.local.test';
    process.env.S3_ROOT_USER = 'test-access-key';
    process.env.S3_ROOT_PASSWORD = 'test-secret-key';
    process.env.S3_REGION = 'us-east-1';
    process.env.S3_BUCKET = 'sinpep-test-bucket';
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_REFRESH_TOKEN;

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StorageService,
        { provide: PatientsService, useValue: { findOne: jest.fn() } },
      ],
    }).compile();

    service = module.get<StorageService>(StorageService);
    mockS3Send = jest.fn();
    (service as any).s3Client = { send: mockS3Send };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('deve reportar driver s3 ativo e mapear fileId para chave patients/<patientId>/<arquivo>', () => {
    expect(service.getActiveDriver()).toBe('s3');
    expect(service.fileIdToS3Key('s3_pat-123_abc-def.pdf')).toBe('patients/pat-123/abc-def.pdf');
  });

  it('deve enviar anexo para o bucket S3 via PutObjectCommand e retornar ID prefixado com s3_', async () => {
    // 1. HeadBucketCommand OK; 2. PutObjectCommand OK
    mockS3Send.mockResolvedValueOnce({}).mockResolvedValueOnce({});

    const fakeFile: any = {
      originalname: 'exame-laboratorial.pdf',
      mimetype: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 fake'),
    };

    const fileId = await service.uploadFile(fakeFile, 'pat-uuid-123');

    expect(fileId).toMatch(/^s3_pat-uuid-123_.+\.pdf$/);
    expect(mockS3Send).toHaveBeenCalledTimes(2);
    const putCommand = mockS3Send.mock.calls[1][0];
    expect(putCommand.input).toEqual(
      expect.objectContaining({
        Bucket: 'sinpep-test-bucket',
        ContentType: 'application/pdf',
      }),
    );
  });

  it('deve recuperar stream do S3 via GetObjectCommand para IDs prefixados com s3_', async () => {
    const bodyStream = Readable.from(['conteudo-pdf']);
    mockS3Send.mockResolvedValueOnce({
      Body: bodyStream,
      ContentType: 'application/pdf',
      Metadata: { originalname: encodeURIComponent('laudo médico.pdf') },
    });

    const result = await service.getFileStream('s3_pat-1_file-99.pdf');

    expect(result.mimeType).toBe('application/pdf');
    expect(result.name).toBe('laudo médico.pdf');
    expect(result.stream).toBe(bodyStream);
  });

  it('deve lançar NotFoundException quando arquivo S3 não existir (NoSuchKey)', async () => {
    mockS3Send.mockRejectedValueOnce({ name: 'NoSuchKey', $metadata: { httpStatusCode: 404 } });

    await expect(service.getFileStream('s3_pat-1_inexistente.pdf')).rejects.toThrow(NotFoundException);
  });

  it('deve acionar fallback do Google Drive para IDs legados sem prefixo s3_', async () => {
    const driveStream = Readable.from(['legado']);
    (service as any).drive = {
      files: {
        get: jest
          .fn()
          .mockResolvedValueOnce({ data: { mimeType: 'image/png', name: 'legado.png' } })
          .mockResolvedValueOnce({ data: driveStream }),
      },
    };

    const result = await service.getFileStream('1AbCdEfGhIjKlMnOpQrStUvWxYz');

    expect(mockS3Send).not.toHaveBeenCalled();
    expect(result).toEqual({
      stream: driveStream,
      mimeType: 'image/png',
      name: 'legado.png',
    });
  });
});
