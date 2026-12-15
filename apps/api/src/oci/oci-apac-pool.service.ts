import {
  Injectable,
  Inject,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, desc, asc, sql, and, ne, inArray } from 'drizzle-orm';
import * as crypto from 'crypto';
import * as schema from '../database/schema';
import { DATABASE_CONNECTION } from '../database/database.constants';
import { AssignOciApacNumberDto } from './dto/oci.dto';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import {
  canManageApacNumber,
  isEpisodeLocked,
  parseApacRangeTxt,
} from './oci-domain.helpers';

@Injectable()
export class OciApacPoolService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async tryAllocateNextApacNumber(
    episodeId: string,
    userId?: string,
  ): Promise<string | null> {
    try {
      const result = await this.db.execute(sql`
        SELECT id, apac_number
        FROM oci_apac_numbers
        WHERE status = 'DISPONIVEL'
        ORDER BY numeric_sequence ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      `);
      const row = (result as any)?.rows?.[0];
      if (!row?.id || !row?.apac_number) {
        return null;
      }

      const nowIso = new Date().toISOString();
      await this.db
        .update(schema.ociApacNumbers)
        .set({
          status: 'EM_USO',
          episodeId,
          assignedByUserId: userId || null,
          assignedAt: nowIso,
        })
        .where(eq(schema.ociApacNumbers.id, row.id));

      await this.db
        .update(schema.ociEpisodes)
        .set({
          apacNumber: row.apac_number,
          updatedAt: nowIso,
        })
        .where(eq(schema.ociEpisodes.id, episodeId));

      return row.apac_number;
    } catch {
      return null;
    }
  }

  async releaseApacNumberForEpisode(episodeId: string, oldApacNumber?: string | null) {
    if (!oldApacNumber) return;
    await this.db
      .update(schema.ociApacNumbers)
      .set({
        status: 'DISPONIVEL',
        episodeId: null,
        assignedByUserId: null,
        assignedAt: null,
      })
      .where(
        and(
          eq(schema.ociApacNumbers.apacNumber, oldApacNumber.trim()),
          eq(schema.ociApacNumbers.episodeId, episodeId),
        ),
      );
  }

  async assignSpecificApacNumberInternal(
    user: AuthenticatedUser,
    ep: typeof schema.ociEpisodes.$inferSelect,
    newApacNumber: string,
  ): Promise<string> {
    if (!canManageApacNumber(user)) {
      throw new ForbiddenException(
        'Apenas Regulador, Coordenador de Unidade ou Administrador pode alterar o número da APAC.',
      );
    }

    const cleanNumber = newApacNumber.trim();
    if (!cleanNumber) {
      throw new BadRequestException('Informe um número de APAC válido.');
    }

    // Verifica se o número já está em uso em OUTRA OCI ativa ou faturada
    const conflictingEpisodes = await this.db
      .select({ id: schema.ociEpisodes.id, protocolNumber: schema.ociEpisodes.protocolNumber })
      .from(schema.ociEpisodes)
      .where(
        and(
          eq(schema.ociEpisodes.apacNumber, cleanNumber),
          ne(schema.ociEpisodes.id, ep.id),
        ),
      )
      .limit(1);

    if (conflictingEpisodes.length > 0) {
      throw new BadRequestException(
        `O número de APAC "${cleanNumber}" já está em uso na OCI ${conflictingEpisodes[0].protocolNumber}.`,
      );
    }

    const [poolEntry] = await this.db
      .select()
      .from(schema.ociApacNumbers)
      .where(eq(schema.ociApacNumbers.apacNumber, cleanNumber))
      .limit(1);

    if (poolEntry && poolEntry.status === 'EM_USO' && poolEntry.episodeId && poolEntry.episodeId !== ep.id) {
      throw new BadRequestException(
        `O número de APAC "${cleanNumber}" já está vinculado a outra OCI na faixa oficial.`,
      );
    }

    // Libera o número anterior de volta para DISPONIVEL (se pertencia à faixa)
    if (ep.apacNumber && ep.apacNumber.trim() !== cleanNumber) {
      await this.releaseApacNumberForEpisode(ep.id, ep.apacNumber);
    }

    // Marca o novo número como EM_USO se ele existir na faixa importada
    if (poolEntry) {
      await this.db
        .update(schema.ociApacNumbers)
        .set({
          status: 'EM_USO',
          episodeId: ep.id,
          assignedByUserId: user.id || user.userId || null,
          assignedAt: new Date().toISOString(),
        })
        .where(eq(schema.ociApacNumbers.id, poolEntry.id));
    }

    return cleanNumber;
  }

  async assignEpisodeApacNumber(user: AuthenticatedUser, episodeId: string, dto: AssignOciApacNumberDto) {
    if (!canManageApacNumber(user)) {
      throw new ForbiddenException(
        'Apenas Regulador, Coordenador de Unidade ou Administrador pode atribuir ou alterar o número da APAC.',
      );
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
        `Não é possível alterar o número da APAC de uma OCI com status "${ep.status}".`,
      );
    }

    const requested = dto.apacNumber?.trim();
    if (!requested) {
      if (ep.apacNumber) {
        throw new BadRequestException(
          'Esta OCI já possui número de APAC. Informe o novo número desejado para substituí-lo.',
        );
      }
      const allocated = await this.tryAllocateNextApacNumber(episodeId, user.id || user.userId);
      if (!allocated) {
        throw new BadRequestException(
          'Não há números de APAC disponíveis na faixa. Importe um arquivo .txt de faixa na aba Numeração APAC.',
        );
      }
      return { episodeId };
    }

    const validated = await this.assignSpecificApacNumberInternal(user, ep, requested);
    await this.db
      .update(schema.ociEpisodes)
      .set({
        apacNumber: validated,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.ociEpisodes.id, episodeId));

    return { episodeId };
  }

  async importApacRangeTxt(user: AuthenticatedUser, file: Express.Multer.File) {
    if (!canManageApacNumber(user)) {
      throw new ForbiddenException(
        'Apenas Regulador, Coordenador de Unidade ou Administrador pode importar faixas de numeração APAC.',
      );
    }
    if (!file || !file.buffer) {
      throw new BadRequestException('Nenhum arquivo .txt enviado.');
    }

    const text = file.buffer.toString('utf-8');
    const parsed = parseApacRangeTxt(text);

    if (parsed.numbers.length === 0) {
      throw new BadRequestException(
        'Nenhum número de APAC válido (formato XXXXXXXXXXXX-D) foi encontrado abaixo da linha de faixa.',
      );
    }

    const nowIso = new Date().toISOString();
    const batchId = crypto.randomUUID();
    const userId = user.id || user.userId || null;

    await this.db.insert(schema.ociApacBatches).values({
      id: batchId,
      unitName: parsed.unitName,
      officeNumber: parsed.officeNumber,
      sequenceName: parsed.sequenceName,
      rangeStart: parsed.rangeStart,
      rangeEnd: parsed.rangeEnd,
      totalCount: parsed.numbers.length,
      sourceFilename: file.originalname || 'faixa-apac.txt',
      importedByUserId: userId,
      createdAt: nowIso,
    });

    // Verifica quais números já existiam para reportar contagem exata
    const allCodes = parsed.numbers.map((n) => n.apacNumber);
    const existingRows = await this.db
      .select({ apacNumber: schema.ociApacNumbers.apacNumber })
      .from(schema.ociApacNumbers)
      .where(inArray(schema.ociApacNumbers.apacNumber, allCodes));
    const existingSet = new Set(existingRows.map((r) => r.apacNumber));

    const toInsert = parsed.numbers
      .filter((n) => !existingSet.has(n.apacNumber))
      .map((n) => ({
        id: crypto.randomUUID(),
        batchId,
        apacNumber: n.apacNumber,
        numericSequence: n.numericSequence,
        status: 'DISPONIVEL',
        episodeId: null,
        assignedByUserId: null,
        assignedAt: null,
        createdAt: nowIso,
      }));

    if (toInsert.length > 0) {
      // Insere em lotes de 200 para eficiência
      for (let i = 0; i < toInsert.length; i += 200) {
        await this.db
          .insert(schema.ociApacNumbers)
          .values(toInsert.slice(i, i + 200))
          .onConflictDoNothing();
      }
    }

    return {
      batchId,
      unitName: parsed.unitName,
      officeNumber: parsed.officeNumber,
      sequenceName: parsed.sequenceName,
      rangeStart: parsed.rangeStart,
      rangeEnd: parsed.rangeEnd,
      totalFound: parsed.numbers.length,
      insertedCount: toInsert.length,
      skippedCount: existingSet.size,
    };
  }

  async listApacNumbers(user: AuthenticatedUser, filters?: { status?: string; search?: string; limit?: number }) {
    if (!canManageApacNumber(user)) {
      throw new ForbiddenException(
        'Apenas Regulador, Coordenador de Unidade ou Administrador pode consultar a faixa de numeração APAC.',
      );
    }

    const [batches, allNumbers] = await Promise.all([
      this.db
        .select()
        .from(schema.ociApacBatches)
        .orderBy(desc(schema.ociApacBatches.createdAt)),
      this.db
        .select()
        .from(schema.ociApacNumbers)
        .orderBy(asc(schema.ociApacNumbers.numericSequence)),
    ]);

    const summary = {
      total: allNumbers.length,
      available: allNumbers.filter((n) => n.status === 'DISPONIVEL').length,
      inUse: allNumbers.filter((n) => n.status === 'EM_USO').length,
      cancelled: allNumbers.filter((n) => n.status === 'CANCELADA').length,
      batchesCount: batches.length,
    };

    const searchNorm = (filters?.search || '').trim().toLowerCase();
    let filtered = allNumbers;
    if (filters?.status && filters.status !== 'ALL') {
      filtered = filtered.filter((n) => n.status === filters.status);
    }
    if (searchNorm) {
      filtered = filtered.filter(
        (n) =>
          n.apacNumber.toLowerCase().includes(searchNorm) ||
          n.numericSequence.toLowerCase().includes(searchNorm),
      );
    }

    const limit = Math.min(Math.max(filters?.limit || 100, 1), 600);
    const sliced = filtered.slice(0, limit);

    const epIds = [...new Set(sliced.map((n) => n.episodeId).filter(Boolean) as string[])];
    const episodesMap = new Map<string, { id: string; protocolNumber: string; status: string; patientName: string | null }>();

    if (epIds.length > 0) {
      const eps = await this.db
        .select()
        .from(schema.ociEpisodes)
        .where(inArray(schema.ociEpisodes.id, epIds));
      const pIds = [...new Set(eps.map((e) => e.patientId))];
      const pats = pIds.length
        ? await this.db.select().from(schema.patients).where(inArray(schema.patients.id, pIds))
        : [];
      const patMap = new Map(pats.map((p) => [p.id, p.name]));
      for (const e of eps) {
        episodesMap.set(e.id, {
          id: e.id,
          protocolNumber: e.protocolNumber,
          status: e.status,
          patientName: patMap.get(e.patientId) || null,
        });
      }
    }

    return {
      summary,
      batches,
      items: sliced.map((n) => ({
        ...n,
        episode: n.episodeId ? episodesMap.get(n.episodeId) || null : null,
      })),
    };
  }

  /**
   * Exclusão definitiva de uma OCI e todos os dados vinculados (exclusivo Administrador).
   * Bloqueia OCIs já faturadas ou concluídas/encerradas; libera vagas agendadas e devolve
   * o número de APAC para a lista de disponíveis.
   */
}
