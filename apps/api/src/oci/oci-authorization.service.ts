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
import {
  AuthorizeOciEpisodeDto,
  BillOciApacDto,
  UpsertOciAuthorizationDto,
} from './dto/oci.dto';
import {
  computeEndCompetency,
  isEpisodeLocked,
  canManageApacNumber,
} from './oci-domain.helpers';
import { OciApacPoolService } from './oci-apac-pool.service';

@Injectable()
export class OciAuthorizationService {
  private readonly apacPoolService: OciApacPoolService;

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
    @Optional()
    apacPoolService?: OciApacPoolService,
  ) {
    this.apacPoolService = apacPoolService ?? new OciApacPoolService(db);
  }

  async authorizeEpisode(user: any, id: string, dto: AuthorizeOciEpisodeDto): Promise<void> {
    const [ep] = await this.db
      .select()
      .from(schema.ociEpisodes)
      .where(eq(schema.ociEpisodes.id, id))
      .limit(1);

    if (!ep) {
      throw new NotFoundException('Episódio OCI não encontrado.');
    }

    if (isEpisodeLocked(ep.status)) {
      throw new BadRequestException(
        `Não é possível alterar autorização de uma OCI com status "${ep.status}".`,
      );
    }

    const incomingApac = dto.apacNumber?.trim();
    if (incomingApac && incomingApac !== (ep.apacNumber || '').trim()) {
      await this.apacPoolService.assignSpecificApacNumberInternal(user, ep, incomingApac);
    }

    const [def] = await this.db
      .select()
      .from(schema.ociDefinitions)
      .where(eq(schema.ociDefinitions.id, ep.ociDefinitionId))
      .limit(1);

    const now = new Date();
    const startComp =
      dto.startCompetency ||
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const endComp = computeEndCompetency(startComp, def?.apacValidityCompetencies || 2);

    await this.db
      .update(schema.ociEpisodes)
      .set({
        status: 'AUTORIZADA',
        authorizedByUserId: user.id || user.userId,
        authorizedAt: now.toISOString(),
        apacNumber: dto.apacNumber?.trim() || ep.apacNumber,
        sisregKey: dto.sisregKey?.trim() || ep.sisregKey,
        executingHealthCenterId: dto.executingHealthCenterId || ep.executingHealthCenterId,
        externalExecutingUnitName: dto.externalExecutingUnitName?.trim() || ep.externalExecutingUnitName,
        externalExecutingUnitCnes: dto.externalExecutingUnitCnes?.trim() || ep.externalExecutingUnitCnes,
        apacStartCompetency: startComp,
        apacEndCompetency: endComp,
        updatedAt: now.toISOString(),
      })
      .where(eq(schema.ociEpisodes.id, id));
  }

  /**
   * Auditoria e Fechamento de Faturamento APAC (PRONTA_FATURAMENTO -> FATURADA).
   */
  async billEpisodeApac(user: any, id: string, dto: BillOciApacDto): Promise<void> {
    const [ep] = await this.db
      .select()
      .from(schema.ociEpisodes)
      .where(eq(schema.ociEpisodes.id, id))
      .limit(1);

    if (!ep) {
      throw new NotFoundException('Episódio OCI não encontrado.');
    }

    if (ep.executionScope !== 'MUNICIPAL') {
      throw new BadRequestException(
        'Apenas OCIs de execução municipal são faturadas em APAC pelo município.',
      );
    }

    const [patient] = await this.db
      .select()
      .from(schema.patients)
      .where(eq(schema.patients.id, ep.patientId))
      .limit(1);

    if (!patient || (patient.cpf || '').replace(/\D/g, '').length !== 11) {
      throw new BadRequestException(
        'Auditoria APAC bloqueada: paciente sem CPF válido (Res. CIB-PB 266/2024).',
      );
    }

    if (!ep.apacNumber) {
      throw new BadRequestException(
        'Auditoria APAC bloqueada: informe o número da autorização APAC antes de faturar.',
      );
    }

    const items = await this.db
      .select()
      .from(schema.ociEpisodeItems)
      .where(eq(schema.ociEpisodeItems.episodeId, id));

    const mandatoryPending = items.filter((i) => i.isMandatory && i.status !== 'REALIZADO');
    if (mandatoryPending.length > 0) {
      throw new BadRequestException(
        `Auditoria APAC bloqueada: procedimentos obrigatórios pendentes (${mandatoryPending.map((m) => m.procedureName).join(', ')}).`,
      );
    }

    const now = new Date();
    const billingCompetency =
      dto.billingCompetency ||
      ep.apacStartCompetency ||
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

    await this.db
      .update(schema.ociEpisodes)
      .set({
        status: 'FATURADA',
        billedByUserId: user.id || user.userId,
        billedAt: now.toISOString(),
        billingCompetency,
        billingNotes: dto.billingNotes?.trim() || null,
        updatedAt: now.toISOString(),
      })
      .where(eq(schema.ociEpisodes.id, id));
  }

  async addEpisodeAuthorization(
    user: any,
    episodeId: string,
    dto: UpsertOciAuthorizationDto,
  ): Promise<void> {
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
        `Não é possível adicionar autorizações em uma OCI com status "${ep.status}".`,
      );
    }

    const [def] = await this.db
      .select()
      .from(schema.ociDefinitions)
      .where(eq(schema.ociDefinitions.id, ep.ociDefinitionId))
      .limit(1);

    const existingAuths = await this.db
      .select()
      .from(schema.ociEpisodeAuthorizations)
      .where(eq(schema.ociEpisodeAuthorizations.episodeId, episodeId));

    const now = new Date();
    const nowIso = now.toISOString();
    const startComp =
      dto.startCompetency?.trim() ||
      ep.apacStartCompetency ||
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const endComp = computeEndCompetency(startComp, def?.apacValidityCompetencies || 2);

    const incomingApac = dto.apacNumber?.trim() || null;
    const isPrimary = dto.isPrimary === true || existingAuths.length === 0;

    if (incomingApac && incomingApac !== (ep.apacNumber || '').trim()) {
      await this.apacPoolService.assignSpecificApacNumberInternal(user, ep, incomingApac);
    }

    // Se já existia autorização legada diretamente na OCI e esta é a 1ª na nova tabela,
    // preserva os dados legados sem perda criando um registro histórico se diferirem.
    if (
      existingAuths.length === 0 &&
      (ep.sisregKey || ep.externalExecutingUnitName || ep.apacNumber) &&
      !isPrimary
    ) {
      await this.db.insert(schema.ociEpisodeAuthorizations).values({
        id: crypto.randomUUID(),
        episodeId,
        procedureLabel: 'Autorização Principal (Registro Anterior)',
        apacNumber: ep.apacNumber,
        sisregKey: ep.sisregKey,
        executingUnitName: ep.externalExecutingUnitName,
        executingUnitCnes: ep.externalExecutingUnitCnes,
        startCompetency: ep.apacStartCompetency || startComp,
        endCompetency: ep.apacEndCompetency || endComp,
        isPrimary: true,
        createdByUserId: ep.authorizedByUserId || user.id || user.userId,
        createdAt: ep.authorizedAt || nowIso,
        updatedAt: nowIso,
      });
    }

    const authId = crypto.randomUUID();
    await this.db.insert(schema.ociEpisodeAuthorizations).values({
      id: authId,
      episodeId,
      episodeItemId: dto.episodeItemId || null,
      procedureLabel: dto.procedureLabel?.trim() || null,
      apacNumber: incomingApac,
      sisregKey: dto.sisregKey?.trim() || null,
      executingUnitName: dto.executingUnitName?.trim() || null,
      executingUnitCnes: dto.executingUnitCnes?.trim() || null,
      startCompetency: startComp,
      endCompetency: endComp,
      notes: dto.notes?.trim() || null,
      isPrimary,
      createdByUserId: user.id || user.userId,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // Sincroniza campos principais da OCI se for primária ou se a OCI ainda estiver SOLICITADA
    const episodePatch: Record<string, any> = {
      updatedAt: nowIso,
    };
    if (ep.status === 'SOLICITADA') {
      episodePatch.status = 'AUTORIZADA';
      episodePatch.authorizedByUserId = user.id || user.userId;
      episodePatch.authorizedAt = nowIso;
    }
    if (isPrimary || !ep.apacStartCompetency) {
      episodePatch.apacStartCompetency = startComp;
      episodePatch.apacEndCompetency = endComp;
    }
    if (incomingApac && (isPrimary || !ep.apacNumber)) {
      episodePatch.apacNumber = incomingApac;
    }
    if (dto.sisregKey?.trim() && (isPrimary || !ep.sisregKey)) {
      episodePatch.sisregKey = dto.sisregKey.trim();
    }
    if (dto.executingUnitName?.trim() && (isPrimary || !ep.externalExecutingUnitName)) {
      episodePatch.externalExecutingUnitName = dto.executingUnitName.trim();
    }
    if (dto.executingUnitCnes?.trim() && (isPrimary || !ep.externalExecutingUnitCnes)) {
      episodePatch.externalExecutingUnitCnes = dto.executingUnitCnes.trim();
    }

    await this.db
      .update(schema.ociEpisodes)
      .set(episodePatch)
      .where(eq(schema.ociEpisodes.id, episodeId));
  }

  async deleteEpisodeAuthorization(user: any, episodeId: string, authId: string): Promise<void> {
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
        `Não é possível remover autorizações de uma OCI com status "${ep.status}".`,
      );
    }

    const [auth] = await this.db
      .select()
      .from(schema.ociEpisodeAuthorizations)
      .where(
        and(
          eq(schema.ociEpisodeAuthorizations.id, authId),
          eq(schema.ociEpisodeAuthorizations.episodeId, episodeId),
        ),
      )
      .limit(1);

    if (!auth) {
      throw new NotFoundException('Autorização NGR não encontrada.');
    }

    if (auth.apacNumber && !canManageApacNumber(user)) {
      throw new ForbiddenException(
        'Apenas Regulador, Coordenador de Unidade ou Administrador pode remover uma autorização com número APAC.',
      );
    }

    await this.db
      .delete(schema.ociEpisodeAuthorizations)
      .where(eq(schema.ociEpisodeAuthorizations.id, authId));
  }
}
