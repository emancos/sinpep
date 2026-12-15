import {
  Injectable,
  Inject,
  Optional,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, and } from 'drizzle-orm';
import * as crypto from 'crypto';
import * as schema from '../database/schema';
import { DATABASE_CONNECTION } from '../database/database.constants';
import { StorageService } from '../storage/storage.service';
import { UploadOciAttachmentDto } from './dto/oci.dto';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { isEpisodeLocked, canManageApacNumber } from './oci-domain.helpers';

@Injectable()
export class OciAttachmentService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
    @Optional()
    private readonly storageService?: StorageService,
  ) {}

  async uploadEpisodeAttachment(
    user: AuthenticatedUser,
    episodeId: string,
    file: Express.Multer.File,
    dto: UploadOciAttachmentDto,
  ) {
    if (!file) {
      throw new BadRequestException('Nenhum arquivo enviado.');
    }
    const allowedMimes = [
      'application/pdf',
      'image/jpeg',
      'image/jpg',
      'image/png',
      'image/webp',
    ];
    if (!allowedMimes.includes((file.mimetype || '').toLowerCase())) {
      throw new BadRequestException(
        'Tipo de arquivo não suportado. Envie PDF, JPG, PNG ou WebP.',
      );
    }
    if (file.size > 15 * 1024 * 1024) {
      throw new BadRequestException('O arquivo excede o limite máximo de 15 MB.');
    }

    const [ep] = await this.db
      .select()
      .from(schema.ociEpisodes)
      .where(eq(schema.ociEpisodes.id, episodeId))
      .limit(1);

    if (!ep) {
      throw new NotFoundException('Episódio OCI não encontrado.');
    }
    if (isEpisodeLocked(ep.status)) {
      throw new BadRequestException(
        `Não é possível anexar arquivos em uma OCI com status "${ep.status}".`,
      );
    }
    if (!this.storageService) {
      throw new BadRequestException('Serviço de armazenamento indisponível.');
    }

    const storageKey = await this.storageService.uploadFile(file, ep.patientId);
    const nowIso = new Date().toISOString();

    const [created] = await this.db
      .insert(schema.ociEpisodeAttachments)
      .values({
        id: crypto.randomUUID(),
        episodeId,
        fileName: file.originalname || 'anexo',
        storageKey,
        mimeType: file.mimetype || 'application/octet-stream',
        fileSize: file.size || 0,
        category: dto.category || 'OUTRO',
        description: dto.description?.trim() || null,
        uploadedByUserId: user.id || user.userId,
        createdAt: nowIso,
      })
      .returning();

    return created;
  }

  async getEpisodeAttachmentFile(episodeId: string, attachmentId: string) {
    const [att] = await this.db
      .select()
      .from(schema.ociEpisodeAttachments)
      .where(
        and(
          eq(schema.ociEpisodeAttachments.id, attachmentId),
          eq(schema.ociEpisodeAttachments.episodeId, episodeId),
        ),
      )
      .limit(1);

    if (!att) {
      throw new NotFoundException('Anexo da OCI não encontrado.');
    }
    if (!this.storageService) {
      throw new BadRequestException('Serviço de armazenamento indisponível.');
    }

    const fileData = await this.storageService.getFileStream(att.storageKey);
    return {
      stream: fileData.stream,
      mimeType: att.mimeType || fileData.mimeType || 'application/octet-stream',
      fileName: att.fileName || fileData.name || 'anexo',
    };
  }

  async deleteEpisodeAttachment(user: AuthenticatedUser, episodeId: string, attachmentId: string) {
    const [ep] = await this.db
      .select()
      .from(schema.ociEpisodes)
      .where(eq(schema.ociEpisodes.id, episodeId))
      .limit(1);

    if (!ep) {
      throw new NotFoundException('Episódio OCI não encontrado.');
    }
    if (isEpisodeLocked(ep.status)) {
      throw new BadRequestException(
        `Não é possível excluir anexos de uma OCI com status "${ep.status}".`,
      );
    }

    const [att] = await this.db
      .select()
      .from(schema.ociEpisodeAttachments)
      .where(
        and(
          eq(schema.ociEpisodeAttachments.id, attachmentId),
          eq(schema.ociEpisodeAttachments.episodeId, episodeId),
        ),
      )
      .limit(1);

    if (!att) {
      throw new NotFoundException('Anexo da OCI não encontrado.');
    }

    const userId = user.id || user.userId;
    if (att.uploadedByUserId && att.uploadedByUserId !== userId && !canManageApacNumber(user)) {
      throw new ForbiddenException(
        'Apenas quem enviou o anexo, Regulador, Coordenador ou Administrador pode excluí-lo.',
      );
    }

    await this.db
      .delete(schema.ociEpisodeAttachments)
      .where(eq(schema.ociEpisodeAttachments.id, attachmentId));

    return { deleted: true, id: attachmentId };
  }

  // ============================================================================
  // GESTÃO DE NUMERAÇÃO OFICIAL APAC-OCI (POOL + IMPORTAÇÃO .TXT)
  // ============================================================================

}
