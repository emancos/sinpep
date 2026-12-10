import { Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3';
import { google, drive_v3 } from 'googleapis';
import { Readable } from 'stream';
import * as crypto from 'crypto';
import * as path from 'path';
import { PatientsService } from '../patients/patients.service';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private s3Client: S3Client | null = null;
  private s3Bucket: string = 'sinpep-attachments';
  private bucketVerified = false;
  private drive: drive_v3.Drive | null = null;

  constructor(private readonly patientsService: PatientsService) {
    this.initS3();
    this.initDrive();
  }

  public getActiveDriver(): 's3' | 'gdrive' | 'none' {
    if (this.s3Client) return 's3';
    if (this.drive) return 'gdrive';
    return 'none';
  }

  private initS3() {
    const endpoint = process.env.S3_SERVER_URL || process.env.S3_ENDPOINT;
    const accessKeyId = process.env.S3_ROOT_USER || process.env.S3_ACCESS_KEY_ID;
    const secretAccessKey = process.env.S3_ROOT_PASSWORD || process.env.S3_SECRET_ACCESS_KEY;
    const region = process.env.S3_REGION || 'us-east-1';
    this.s3Bucket = (process.env.S3_BUCKET || 'sinpep-attachments').trim();

    if (!endpoint || !accessKeyId || !secretAccessKey) {
      this.logger.warn('S3 credentials not fully configured (S3_SERVER_URL/S3_ROOT_USER/S3_ROOT_PASSWORD).');
      return;
    }

    try {
      this.s3Client = new S3Client({
        endpoint,
        region,
        credentials: {
          accessKeyId,
          secretAccessKey,
        },
        forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false',
      });
      this.logger.log(`S3 Storage initialized (bucket: ${this.s3Bucket}, region: ${region})`);
    } catch (error) {
      this.logger.error('Failed to initialize S3 client', error);
      this.s3Client = null;
    }
  }

  private initDrive() {
    try {
      if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET || !process.env.GOOGLE_REFRESH_TOKEN) {
        if (!this.s3Client) {
          this.logger.warn('Neither S3 nor Google Drive credentials configured. Uploads will fail.');
        }
        return;
      }

      const oauth2Client = new google.auth.OAuth2(
        process.env.GOOGLE_CLIENT_ID,
        process.env.GOOGLE_CLIENT_SECRET,
        'https://developers.google.com/oauthplayground',
      );

      oauth2Client.setCredentials({
        refresh_token: process.env.GOOGLE_REFRESH_TOKEN,
      });

      this.drive = google.drive({ version: 'v3', auth: oauth2Client });
      this.logger.log(
        this.s3Client
          ? 'Google Drive initialized as legacy fallback driver'
          : 'Google Drive initialized via OAuth2',
      );
    } catch (error) {
      this.logger.error('Failed to initialize Google Drive', error);
    }
  }

  private async ensureBucketExists(): Promise<void> {
    if (!this.s3Client || this.bucketVerified) return;

    try {
      await this.s3Client.send(new HeadBucketCommand({ Bucket: this.s3Bucket }));
      this.bucketVerified = true;
    } catch (err: any) {
      const status = err?.$metadata?.httpStatusCode;
      if (status === 404 || err?.name === 'NotFound' || err?.name === 'NoSuchBucket') {
        this.logger.log(`Creating S3 bucket "${this.s3Bucket}"...`);
        await this.s3Client.send(new CreateBucketCommand({ Bucket: this.s3Bucket }));
        this.bucketVerified = true;
      } else {
        throw err;
      }
    }
  }

  public fileIdToS3Key(fileId: string): string {
    // Formato: s3_<patientId>_<uuid><ext> -> patients/<patientId>/<uuid><ext>
    const withoutPrefix = fileId.startsWith('s3_') ? fileId.slice(3) : fileId;
    const firstSep = withoutPrefix.indexOf('_');
    if (firstSep === -1) {
      return `patients/general/${withoutPrefix}`;
    }
    const patientSegment = withoutPrefix.slice(0, firstSep);
    const objectSegment = withoutPrefix.slice(firstSep + 1);
    return `patients/${patientSegment}/${objectSegment}`;
  }

  private async getPatientFolderId(patientId: string): Promise<string> {
    const rootFolderId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID;
    if (!rootFolderId) {
      throw new InternalServerErrorException('GOOGLE_DRIVE_ROOT_FOLDER_ID is not set');
    }

    const patient = await this.patientsService.findOne(patientId);
    if (!patient) {
      throw new NotFoundException('Paciente não encontrado');
    }

    const identifier = patient.cpf || patient.cns || patient.id.split('-')[0];
    const folderName = `${patient.name} - ${identifier}`;
    const escapedFolderName = folderName.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

    const res = await this.drive!.files.list({
      q: `mimeType='application/vnd.google-apps.folder' and name='${escapedFolderName}' and '${rootFolderId}' in parents and trashed=false`,
      fields: 'files(id, name)',
    });

    if (res.data.files && res.data.files.length > 0) {
      return res.data.files[0].id!;
    }

    const folder = await this.drive!.files.create({
      requestBody: {
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [rootFolderId],
      },
      fields: 'id',
    });

    return folder.data.id!;
  }

  async uploadFile(file: Express.Multer.File, patientId: string): Promise<string> {
    // 1. Driver Primário: S3 / MinIO (1 única requisição)
    if (this.s3Client) {
      try {
        await this.ensureBucketExists();

        const safePatientId = String(patientId || 'general').replace(/[^a-zA-Z0-9-]/g, '');
        const rawExt = path.extname(file.originalname || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
        const uniqueName = `${crypto.randomUUID()}${rawExt}`;
        const fileId = `s3_${safePatientId}_${uniqueName}`;
        const key = this.fileIdToS3Key(fileId);

        await this.s3Client.send(
          new PutObjectCommand({
            Bucket: this.s3Bucket,
            Key: key,
            Body: file.buffer,
            ContentType: file.mimetype || 'application/octet-stream',
            Metadata: {
              originalname: encodeURIComponent(file.originalname || uniqueName),
              patientid: safePatientId,
            },
          }),
        );

        return fileId;
      } catch (error) {
        this.logger.error('Error uploading file to S3', error);
        throw new InternalServerErrorException('Falha ao enviar arquivo para o armazenamento S3');
      }
    }

    // 2. Fallback: Google Drive
    if (!this.drive) {
      throw new InternalServerErrorException('Nenhum serviço de armazenamento (S3 ou Google Drive) configurado');
    }

    try {
      const folderId = await this.getPatientFolderId(patientId);

      const uploaded = await this.drive.files.create({
        requestBody: {
          name: file.originalname,
          parents: [folderId],
        },
        media: {
          mimeType: file.mimetype,
          body: Readable.from(file.buffer),
        },
        fields: 'id',
      });

      return uploaded.data.id!;
    } catch (error) {
      this.logger.error('Error uploading file to Drive', error);
      throw new InternalServerErrorException('Failed to upload file');
    }
  }

  async getFileStream(fileId: string) {
    // 1. Arquivos armazenados no S3 (prefixo s3_)
    if (fileId.startsWith('s3_')) {
      if (!this.s3Client) {
        throw new InternalServerErrorException('Armazenamento S3 não configurado');
      }

      try {
        const key = this.fileIdToS3Key(fileId);
        const response = await this.s3Client.send(
          new GetObjectCommand({
            Bucket: this.s3Bucket,
            Key: key,
          }),
        );

        if (!response.Body) {
          throw new NotFoundException('Arquivo não encontrado no armazenamento S3');
        }

        const stream =
          response.Body instanceof Readable
            ? response.Body
            : Readable.from(await (response.Body as any).transformToByteArray());

        const rawName = response.Metadata?.originalname;
        let decodedName = path.basename(key);
        if (rawName) {
          try {
            decodedName = decodeURIComponent(rawName);
          } catch {
            decodedName = rawName;
          }
        }

        return {
          stream,
          mimeType: response.ContentType || 'application/octet-stream',
          name: decodedName,
        };
      } catch (error: any) {
        if (error instanceof NotFoundException) throw error;
        const status = error?.$metadata?.httpStatusCode;
        if (status === 404 || error?.name === 'NoSuchKey' || error?.name === 'NotFound') {
          throw new NotFoundException('Arquivo não encontrado no armazenamento S3');
        }
        this.logger.error(`Error downloading file ${fileId} from S3`, error);
        throw new InternalServerErrorException('Erro ao recuperar arquivo do armazenamento S3');
      }
    }

    // 2. Fallback para anexos legados no Google Drive
    if (!this.drive) {
      throw new NotFoundException('Arquivo legado não disponível (Google Drive não configurado)');
    }

    try {
      const [metadata, stream] = await Promise.all([
        this.drive.files.get({ fileId, fields: 'mimeType, name' }),
        this.drive.files.get({ fileId, alt: 'media' }, { responseType: 'stream' }),
      ]);

      return {
        stream: stream.data,
        mimeType: metadata.data.mimeType,
        name: metadata.data.name,
      };
    } catch (error: any) {
      const errDetail = error?.response?.data || error?.message;
      this.logger.error(`Error downloading file ${fileId} from Drive: ${JSON.stringify(errDetail)}`, error);
      if (error?.response?.data?.error === 'invalid_grant' || String(errDetail).includes('invalid_grant')) {
        throw new InternalServerErrorException(
          'Autenticação com o Google Drive expirou ou foi revogada (invalid_grant). Renove o refresh token no arquivo .env.',
        );
      }
      throw new NotFoundException('Arquivo não encontrado no Google Drive');
    }
  }
}
