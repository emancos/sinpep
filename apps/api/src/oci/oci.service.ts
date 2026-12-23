import {
  Injectable,
  Inject,
  Optional,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, desc, and, inArray, asc, gte, lte, ne, sql } from 'drizzle-orm';
import * as crypto from 'crypto';
import * as schema from '../database/schema';
import { DATABASE_CONNECTION } from '../database/database.constants';
import { StorageService } from '../storage/storage.service';
import { formatSemanticOciProcedureName } from './oci-catalog.data';
import {
  AssignOciApacNumberDto,
  AuthorizeOciEpisodeDto,
  BillOciApacDto,
  ConcludeOciEpisodeDto,
  CreateOciEpisodeDto,
  RecordOciAbsenceDto,
  ScheduleOciItemDto,
  TransitionOciStatusDto,
  UpdateOciDefinitionScopeDto,
  UpdateOciEpisodeDto,
  UpdateOciEpisodeItemDto,
  UploadOciAttachmentDto,
  UpsertOciAuthorizationDto,
  UpsertOciParTargetDto,
} from './dto/oci.dto';
import {
  SlaSemaphore,
  computeEndCompetency,
  calculateAgeYears,
  computeSlaInfo,
  doesSlotMatchOciProcedure,
  isEpisodeLocked,
  canManageApacNumber,
} from './oci-domain.helpers';
import { OciCatalogService } from './oci-catalog.service';
import { OciIndicatorsService } from './oci-indicators.service';
import { OciAttachmentService } from './oci-attachment.service';
import { OciApacPoolService } from './oci-apac-pool.service';
import { OciSchedulingService } from './oci-scheduling.service';
import { OciAuthorizationService } from './oci-authorization.service';

export * from './oci-domain.helpers';

@Injectable()
export class OciService {
  private readonly catalogService: OciCatalogService;
  private readonly indicatorsService: OciIndicatorsService;
  private readonly attachmentService: OciAttachmentService;
  private readonly apacPoolService: OciApacPoolService;
  private readonly schedulingService: OciSchedulingService;
  private readonly authorizationService: OciAuthorizationService;

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
    @Optional()
    private readonly storageService?: StorageService,
    @Optional()
    catalogService?: OciCatalogService,
    @Optional()
    indicatorsService?: OciIndicatorsService,
    @Optional()
    attachmentService?: OciAttachmentService,
    @Optional()
    apacPoolService?: OciApacPoolService,
    @Optional()
    schedulingService?: OciSchedulingService,
    @Optional()
    authorizationService?: OciAuthorizationService,
  ) {
    this.catalogService = catalogService ?? new OciCatalogService(db);
    this.indicatorsService = indicatorsService ?? new OciIndicatorsService(db, this.catalogService);
    this.attachmentService = attachmentService ?? new OciAttachmentService(db, storageService);
    this.apacPoolService = apacPoolService ?? new OciApacPoolService(db);
    this.schedulingService = schedulingService ?? new OciSchedulingService(db);
    this.authorizationService =
      authorizationService ?? new OciAuthorizationService(db, this.apacPoolService);
  }

  async ensureCatalogSeeded(): Promise<void> {
    return this.catalogService.ensureCatalogSeeded();
  }

  async listDefinitions(filters?: Parameters<OciCatalogService['listDefinitions']>[0]) {
    return this.catalogService.listDefinitions(filters);
  }

  async updateDefinitionScope(user: any, id: string, dto: UpdateOciDefinitionScopeDto) {
    return this.catalogService.updateDefinitionScope(user, id, dto);
  }

  async createEpisode(user: any, dto: CreateOciEpisodeDto) {
    await this.ensureCatalogSeeded();

    // 1. Valida paciente e obrigatoriedade de CPF (Res. CIB-PB 266/2024)
    const [patient] = await this.db
      .select()
      .from(schema.patients)
      .where(eq(schema.patients.id, dto.patientId))
      .limit(1);

    if (!patient) {
      throw new NotFoundException('Paciente não encontrado.');
    }

    const cpfDigits = (patient.cpf || '').replace(/\D/g, '');
    if (cpfDigits.length !== 11) {
      throw new BadRequestException(
        'CPF válido do paciente é obrigatório para abertura de OCI e faturamento APAC (Resolução CIB-PB nº 266/2024). Atualize o cadastro do paciente antes de prosseguir.',
      );
    }

    // 2. Valida definição OCI
    const [definition] = await this.db
      .select()
      .from(schema.ociDefinitions)
      .where(eq(schema.ociDefinitions.id, dto.ociDefinitionId))
      .limit(1);

    if (!definition) {
      throw new NotFoundException('Definição de OCI não encontrada.');
    }

    // 3. Valida faixa etária
    const patientAge = calculateAgeYears(patient.birthDate);
    if (patientAge < definition.minAge || patientAge > definition.maxAge) {
      throw new BadRequestException(
        `Paciente com ${patientAge} anos fora da faixa etária permitida para ${definition.name} (${definition.minAge} a ${definition.maxAge} anos).`,
      );
    }

    // 4. Valida sexo permitido
    const patientGenderNorm = (patient.gender || '').trim().toUpperCase();
    const isFemale = patientGenderNorm.startsWith('F');
    const isMale = patientGenderNorm.startsWith('M');
    if (definition.genderAllowed === 'F' && !isFemale) {
      throw new BadRequestException(`A OCI ${definition.name} é restrita a pacientes do sexo Feminino.`);
    }
    if (definition.genderAllowed === 'M' && !isMale) {
      throw new BadRequestException(`A OCI ${definition.name} é restrita a pacientes do sexo Masculino.`);
    }

    const requestingHealthCenterId =
      dto.requestingHealthCenterId || user?.healthCenterId || patient.healthCenterId;

    if (!requestingHealthCenterId) {
      throw new BadRequestException('Unidade de Saúde Solicitante (UBS) não informada.');
    }

    const executionScope = dto.executionScope || (definition.defaultExecutionScope as 'MUNICIPAL' | 'REGIONAL_EXTERNA');

    // 5. Calcula prazo SLA (30 dias Oncologia | 60 dias demais)
    const now = new Date();
    const deadline = new Date(now.getTime() + definition.slaDays * 24 * 60 * 60 * 1000);
    const slaDeadlineDate = deadline.toISOString().slice(0, 10);

    // 6. Gera protocolo único OCI-AAAA-XXXX
    const year = now.getFullYear();
    const randomSuffix = String(Math.floor(1000 + Math.random() * 9000));
    const protocolNumber = `OCI-${year}-${randomSuffix}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const episodeId = crypto.randomUUID();
    const nowIso = now.toISOString();

    await this.db.insert(schema.ociEpisodes).values({
      id: episodeId,
      protocolNumber,
      patientId: patient.id,
      ociDefinitionId: definition.id,
      parentEpisodeId: dto.parentEpisodeId || null,
      regulationRequestId: dto.regulationRequestId || null,
      executionScope,
      requestingHealthCenterId,
      executingHealthCenterId: dto.executingHealthCenterId || null,
      externalExecutingUnitName: dto.externalExecutingUnitName || null,
      externalExecutingUnitCnes: dto.externalExecutingUnitCnes || null,
      sisregKey: dto.sisregKey || null,
      status: 'SOLICITADA',
      cid10Primary: dto.cid10Primary.trim().toUpperCase(),
      cid10Secondary: dto.cid10Secondary?.trim().toUpperCase() || null,
      cid10Associated: dto.cid10Associated?.trim().toUpperCase() || null,
      clinicalHypothesis: dto.clinicalHypothesis.trim(),
      clinicalJustification: dto.clinicalJustification.trim(),
      conservativeTreatmentNotes: dto.conservativeTreatmentNotes?.trim() || null,
      requestedByUserId: user.id || user.userId,
      slaDeadlineDate,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    // 7. Cria automaticamente os itens do pacote (obrigatórios e eventuais)
    const defProcedures = await this.db
      .select()
      .from(schema.ociDefinitionProcedures)
      .where(eq(schema.ociDefinitionProcedures.ociDefinitionId, definition.id))
      .orderBy(asc(schema.ociDefinitionProcedures.sortOrder));

    for (const proc of defProcedures) {
      await this.db.insert(schema.ociEpisodeItems).values({
        id: crypto.randomUUID(),
        episodeId,
        definitionProcedureId: proc.id,
        sigtapCode: proc.sigtapCode,
        procedureName: formatSemanticOciProcedureName(
          proc.name,
          definition.specialtyArea,
          proc.category,
        ),
        category: proc.category,
        isMandatory: proc.isMandatory,
        quantity: 1,
        status: 'PENDENTE',
        excludeFromBpa: executionScope === 'MUNICIPAL',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }

    // Alocação automática de número APAC oficial (somente para OCIs de execução MUNICIPAL)
    if (executionScope === 'MUNICIPAL') {
      await this.apacPoolService.tryAllocateNextApacNumber(episodeId, user.id || user.userId);
    }

    return this.getEpisodeById(episodeId);
  }

  async listEpisodes(filters?: {
    status?: string;
    executionScope?: string;
    specialtyArea?: string;
    patientId?: string;
    search?: string;
  }) {
    await this.ensureCatalogSeeded();

    const episodes = await this.db
      .select()
      .from(schema.ociEpisodes)
      .orderBy(desc(schema.ociEpisodes.createdAt));

    if (episodes.length === 0) {
      return {
        items: [],
        summary: {
          total: 0,
          municipal: 0,
          regional: 0,
          active: 0,
          slaCritical: 0,
          readyForApac: 0,
        },
      };
    }

    const defIds = [...new Set(episodes.map((e) => e.ociDefinitionId))];
    const patientIds = [...new Set(episodes.map((e) => e.patientId))];
    const hcIds = [
      ...new Set(
        episodes
          .flatMap((e) => [e.requestingHealthCenterId, e.executingHealthCenterId])
          .filter(Boolean) as string[],
      ),
    ];
    const epIds = episodes.map((e) => e.id);

    const [defs, patientsList, hcs, allItems] = await Promise.all([
      this.db.select().from(schema.ociDefinitions).where(inArray(schema.ociDefinitions.id, defIds)),
      this.db.select().from(schema.patients).where(inArray(schema.patients.id, patientIds)),
      hcIds.length
        ? this.db.select().from(schema.healthCenters).where(inArray(schema.healthCenters.id, hcIds))
        : Promise.resolve([]),
      this.db.select().from(schema.ociEpisodeItems).where(inArray(schema.ociEpisodeItems.episodeId, epIds)),
    ]);

    const defMap = new Map(defs.map((d) => [d.id, d]));
    const patientMap = new Map(patientsList.map((p) => [p.id, p]));
    const hcMap = new Map(hcs.map((h) => [h.id, h]));
    const itemsByEp = new Map<string, typeof allItems>();
    for (const it of allItems) {
      const list = itemsByEp.get(it.episodeId) || [];
      list.push(it);
      itemsByEp.set(it.episodeId, list);
    }

    const searchNorm = (filters?.search || '').trim().toLowerCase();

    const enriched = episodes
      .map((ep) => {
        const def = defMap.get(ep.ociDefinitionId);
        const patient = patientMap.get(ep.patientId);
        const reqHc = hcMap.get(ep.requestingHealthCenterId);
        const execHc = ep.executingHealthCenterId ? hcMap.get(ep.executingHealthCenterId) : null;
        const epItems = itemsByEp.get(ep.id) || [];
        const mandatoryItems = epItems.filter((i) => i.isMandatory);
        const mandatoryDone = mandatoryItems.filter((i) => i.status === 'REALIZADO').length;
        const sla = computeSlaInfo(ep.createdAt, ep.slaDeadlineDate, def?.slaDays || 60, ep.status);

        return {
          ...ep,
          definition: def || null,
          patient: patient
            ? {
                id: patient.id,
                name: patient.name,
                cpf: patient.cpf,
                cns: patient.cns,
                birthDate: patient.birthDate,
                gender: patient.gender,
              }
            : null,
          requestingHealthCenter: reqHc ? { id: reqHc.id, name: reqHc.name, cnes: reqHc.cnes } : null,
          executingHealthCenter: execHc ? { id: execHc.id, name: execHc.name, cnes: execHc.cnes } : null,
          mandatoryProgress: {
            done: mandatoryDone,
            total: mandatoryItems.length,
          },
          sla,
        };
      })
      .filter((ep) => {
        if (filters?.status && ep.status !== filters.status) return false;
        if (filters?.executionScope && ep.executionScope !== filters.executionScope) return false;
        if (filters?.specialtyArea && ep.definition?.specialtyArea !== filters.specialtyArea) return false;
        if (filters?.patientId && ep.patientId !== filters.patientId) return false;
        if (searchNorm) {
          const hay = [
            ep.protocolNumber,
            ep.apacNumber,
            ep.patient?.name,
            ep.patient?.cpf,
            ep.definition?.name,
            ep.definition?.formattedCode,
          ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!hay.includes(searchNorm)) return false;
        }
        return true;
      });

    const activeStatuses = new Set([
      'SOLICITADA',
      'DEVOLVIDA',
      'AUTORIZADA',
      'EM_EXECUCAO',
      'AGUARDANDO_EXAMES',
      'AGUARDANDO_RETORNO',
    ]);

    return {
      items: enriched,
      summary: {
        total: enriched.length,
        municipal: enriched.filter((e) => e.executionScope === 'MUNICIPAL').length,
        regional: enriched.filter((e) => e.executionScope === 'REGIONAL_EXTERNA').length,
        active: enriched.filter((e) => activeStatuses.has(e.status)).length,
        slaCritical: enriched.filter((e) => e.sla.semaphore !== 'VERDE' && activeStatuses.has(e.status)).length,
        readyForApac: enriched.filter((e) => e.status === 'PRONTA_FATURAMENTO').length,
      },
    };
  }

  async getActiveEpisodesForPatient(patientId: string) {
    const { items } = await this.listEpisodes({ patientId });
    const closedStatuses = new Set(['CONCLUIDA', 'PRONTA_FATURAMENTO', 'FATURADA', 'CANCELADA', 'NEGADA']);
    const active = items.filter((e) => !closedStatuses.has(e.status));
    if (active.length === 0) return [];

    const epIds = active.map((a) => a.id);
    const epItems = await this.db
      .select()
      .from(schema.ociEpisodeItems)
      .where(inArray(schema.ociEpisodeItems.episodeId, epIds));

    return active.map((ep) => ({
      ...ep,
      items: epItems.filter((i) => i.episodeId === ep.id),
    }));
  }

  async getEpisodeById(id: string) {
    const [ep] = await this.db
      .select()
      .from(schema.ociEpisodes)
      .where(eq(schema.ociEpisodes.id, id))
      .limit(1);

    if (!ep) {
      throw new NotFoundException('Episódio OCI não encontrado.');
    }

    const [def] = await this.db
      .select()
      .from(schema.ociDefinitions)
      .where(eq(schema.ociDefinitions.id, ep.ociDefinitionId))
      .limit(1);

    const [patient] = await this.db
      .select()
      .from(schema.patients)
      .where(eq(schema.patients.id, ep.patientId))
      .limit(1);

    const phones = await this.db
      .select()
      .from(schema.patientPhones)
      .where(eq(schema.patientPhones.patientId, ep.patientId));

    const [reqHc] = await this.db
      .select()
      .from(schema.healthCenters)
      .where(eq(schema.healthCenters.id, ep.requestingHealthCenterId))
      .limit(1);

    const execHc = ep.executingHealthCenterId
      ? (
          await this.db
            .select()
            .from(schema.healthCenters)
            .where(eq(schema.healthCenters.id, ep.executingHealthCenterId))
            .limit(1)
        )[0] || null
      : null;

    const userIds = [ep.requestedByUserId, ep.authorizedByUserId, ep.concludedByUserId].filter(
      Boolean,
    ) as string[];
    const relatedUsers = userIds.length
      ? await this.db.select().from(schema.users).where(inArray(schema.users.id, userIds))
      : [];
    const userMap = new Map(relatedUsers.map((u) => [u.id, { id: u.id, name: u.name, email: u.email }]));

    const rawItems = await this.db
      .select()
      .from(schema.ociEpisodeItems)
      .where(eq(schema.ociEpisodeItems.episodeId, ep.id));

    const items = rawItems.map((it) => ({
      ...it,
      procedureName: formatSemanticOciProcedureName(
        it.procedureName,
        def?.specialtyArea,
        it.category,
      ),
    }));

    const siblingDefinitions = def
      ? await this.listDefinitions({ specialtyArea: def.specialtyArea })
      : [];

    const [rawAttachments, rawAuthorizations] = await Promise.all([
      this.db
        .select()
        .from(schema.ociEpisodeAttachments)
        .where(eq(schema.ociEpisodeAttachments.episodeId, ep.id))
        .orderBy(desc(schema.ociEpisodeAttachments.createdAt)),
      this.db
        .select()
        .from(schema.ociEpisodeAuthorizations)
        .where(eq(schema.ociEpisodeAuthorizations.episodeId, ep.id))
        .orderBy(asc(schema.ociEpisodeAuthorizations.createdAt)),
    ]);

    const extraUserIds = [
      ...rawAttachments.map((a) => a.uploadedByUserId),
      ...rawAuthorizations.map((a) => a.createdByUserId),
    ].filter((uid): uid is string => Boolean(uid) && !userMap.has(uid as string));

    if (extraUserIds.length > 0) {
      const extraUsers = await this.db
        .select()
        .from(schema.users)
        .where(inArray(schema.users.id, [...new Set(extraUserIds)]));
      for (const u of extraUsers) {
        userMap.set(u.id, { id: u.id, name: u.name, email: u.email });
      }
    }

    const attachments = rawAttachments.map((att) => ({
      ...att,
      uploadedByUser: att.uploadedByUserId ? userMap.get(att.uploadedByUserId) || null : null,
    }));

    const authorizations = rawAuthorizations.map((auth) => ({
      ...auth,
      createdByUser: auth.createdByUserId ? userMap.get(auth.createdByUserId) || null : null,
    }));

    const sla = computeSlaInfo(ep.createdAt, ep.slaDeadlineDate, def?.slaDays || 60, ep.status);
    const mandatoryItems = items.filter((i) => i.isMandatory);
    const mandatoryPending = mandatoryItems.filter((i) => i.status !== 'REALIZADO');

    return {
      ...ep,
      definition: def || null,
      siblingDefinitions,
      patient: patient
        ? {
            ...patient,
            phone: phones[0]?.phoneNumber || null,
          }
        : null,
      requestingHealthCenter: reqHc || null,
      executingHealthCenter: execHc,
      requestedByUser: userMap.get(ep.requestedByUserId) || null,
      authorizedByUser: ep.authorizedByUserId ? userMap.get(ep.authorizedByUserId) || null : null,
      concludedByUser: ep.concludedByUserId ? userMap.get(ep.concludedByUserId) || null : null,
      items,
      attachments,
      authorizations,
      isLocked: isEpisodeLocked(ep.status),
      sla,
      apacAudit: {
        hasValidCpf: Boolean((patient?.cpf || '').replace(/\D/g, '').length === 11),
        allMandatoryDone: mandatoryPending.length === 0,
        mandatoryPendingCount: mandatoryPending.length,
        hasApacNumber: Boolean(ep.apacNumber),
        hasValidityCompetencies: Boolean(ep.apacStartCompetency && ep.apacEndCompetency),
        readyForBilling:
          ep.executionScope === 'MUNICIPAL' &&
          Boolean((patient?.cpf || '').replace(/\D/g, '').length === 11) &&
          mandatoryPending.length === 0 &&
          Boolean(ep.apacNumber),
      },
    };
  }

  async authorizeEpisode(user: any, id: string, dto: AuthorizeOciEpisodeDto) {
    await this.authorizationService.authorizeEpisode(user, id, dto);
    return this.getEpisodeById(id);
  }

  async updateEpisodeItem(episodeId: string, itemId: string, dto: UpdateOciEpisodeItemDto) {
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
        `Não é possível alterar procedimentos de uma OCI com status "${ep.status}".`,
      );
    }

    const [item] = await this.db
      .select()
      .from(schema.ociEpisodeItems)
      .where(
        and(eq(schema.ociEpisodeItems.id, itemId), eq(schema.ociEpisodeItems.episodeId, episodeId)),
      )
      .limit(1);

    if (!item) {
      throw new NotFoundException('Procedimento do episódio OCI não encontrado.');
    }

    const nowIso = new Date().toISOString();
    const performedAt =
      dto.status === 'REALIZADO'
        ? dto.performedAt || nowIso.slice(0, 10)
        : null;

    await this.db
      .update(schema.ociEpisodeItems)
      .set({
        status: dto.status,
        performedAt,
        resultSummary: dto.resultSummary !== undefined ? dto.resultSummary : item.resultSummary,
        quantity: dto.quantity ?? item.quantity,
        updatedAt: nowIso,
      })
      .where(eq(schema.ociEpisodeItems.id, itemId));

    // Atualiza datas e status do episódio automaticamente (avançando ou retrocedendo no Kanban)
    const allItems = await this.db
      .select()
      .from(schema.ociEpisodeItems)
      .where(eq(schema.ociEpisodeItems.episodeId, episodeId));

    let nextStatus = ep.status;
    let firstConsultationDate = ep.firstConsultationDate;

    if (item.category === 'CONSULTA' && dto.status === 'REALIZADO' && !firstConsultationDate) {
      firstConsultationDate = performedAt || nowIso.slice(0, 10);
    } else if (
      item.category === 'CONSULTA' &&
      dto.status !== 'REALIZADO' &&
      !allItems.some((i) => i.category === 'CONSULTA' && i.status === 'REALIZADO')
    ) {
      firstConsultationDate = null;
    }

    if (!['CONCLUIDA', 'PRONTA_FATURAMENTO', 'FATURADA', 'CANCELADA', 'NEGADA'].includes(ep.status)) {
      const anyDone = allItems.some((i) => i.status === 'REALIZADO');
      const anyScheduled = allItems.some((i) => i.status === 'AGENDADO');
      const mandatoryExamsPending = allItems.some(
        (i) => i.isMandatory && i.category === 'EXAME' && i.status !== 'REALIZADO',
      );
      if (anyDone) {
        nextStatus = mandatoryExamsPending ? 'AGUARDANDO_EXAMES' : 'AGUARDANDO_RETORNO';
      } else if (['EM_EXECUCAO', 'AGUARDANDO_EXAMES', 'AGUARDANDO_RETORNO'].includes(ep.status)) {
        if (anyScheduled) {
          nextStatus = 'EM_EXECUCAO';
        } else if (ep.authorizedAt || ep.apacStartCompetency) {
          nextStatus = 'AUTORIZADA';
        } else {
          nextStatus = 'SOLICITADA';
        }
      }
    }

    await this.db
      .update(schema.ociEpisodes)
      .set({
        status: nextStatus,
        firstConsultationDate,
        updatedAt: nowIso,
      })
      .where(eq(schema.ociEpisodes.id, episodeId));

    return this.getEpisodeById(episodeId);
  }

  /**
   * Vincula um prontuário médico salvo ao episódio OCI ativo, marcando consulta/retorno realizado.
   */
  async linkMedicalRecordToEpisode(
    episodeId: string,
    medicalRecordId: string,
    recordDateIso: string,
    observationSummary?: string,
  ) {
    const [ep] = await this.db
      .select()
      .from(schema.ociEpisodes)
      .where(eq(schema.ociEpisodes.id, episodeId))
      .limit(1);

    if (!ep) return;

    const items = await this.db
      .select()
      .from(schema.ociEpisodeItems)
      .where(eq(schema.ociEpisodeItems.episodeId, episodeId));

    const dateOnly = recordDateIso.slice(0, 10);
    const consultationItem = items.find((i) => i.category === 'CONSULTA');

    if (consultationItem) {
      const nextQty =
        consultationItem.status === 'REALIZADO'
          ? Math.min(2, (consultationItem.quantity || 1) + 1)
          : 1;
      await this.db
        .update(schema.ociEpisodeItems)
        .set({
          status: 'REALIZADO',
          medicalRecordId,
          performedAt: consultationItem.performedAt || dateOnly,
          quantity: nextQty,
          resultSummary:
            consultationItem.resultSummary ||
            (observationSummary ? observationSummary.slice(0, 240) : 'Consulta especializada registrada no SINPEP.'),
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.ociEpisodeItems.id, consultationItem.id));
    }

    const firstDate = ep.firstConsultationDate || dateOnly;
    const returnDate = ep.firstConsultationDate ? dateOnly : ep.returnConsultationDate;
    const nextStatus =
      ep.status === 'SOLICITADA' || ep.status === 'AUTORIZADA' ? 'EM_EXECUCAO' : ep.status;

    await this.db
      .update(schema.ociEpisodes)
      .set({
        firstConsultationDate: firstDate,
        returnConsultationDate: returnDate,
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.ociEpisodes.id, episodeId));
  }

  async concludeEpisode(user: any, id: string, dto: ConcludeOciEpisodeDto) {
    const [ep] = await this.db
      .select()
      .from(schema.ociEpisodes)
      .where(eq(schema.ociEpisodes.id, id))
      .limit(1);

    if (!ep) {
      throw new NotFoundException('Episódio OCI não encontrado.');
    }

    const items = await this.db
      .select()
      .from(schema.ociEpisodeItems)
      .where(eq(schema.ociEpisodeItems.episodeId, id));

    const mandatoryPending = items.filter((i) => i.isMandatory && i.status !== 'REALIZADO');
    if (
      ep.executionScope === 'MUNICIPAL' &&
      mandatoryPending.length > 0 &&
      !dto.forceWithoutMandatory
    ) {
      const names = mandatoryPending.map((m) => m.procedureName).join(', ');
      throw new BadRequestException(
        `Não é possível concluir a OCI municipal para faturamento APAC enquanto houver procedimentos obrigatórios pendentes: ${names}.`,
      );
    }

    const nowIso = new Date().toISOString();
    const isReadyForApac =
      ep.executionScope === 'MUNICIPAL' &&
      mandatoryPending.length === 0 &&
      Boolean(ep.apacNumber);

    await this.db
      .update(schema.ociEpisodes)
      .set({
        status: isReadyForApac ? 'PRONTA_FATURAMENTO' : 'CONCLUIDA',
        outcomeType: dto.outcomeType,
        outcomeDetails: dto.outcomeDetails?.trim() || null,
        cid10Primary: dto.cid10Primary?.trim().toUpperCase() || ep.cid10Primary,
        counterReferralOrientations: dto.counterReferralOrientations.trim(),
        returnConsultationDate: dto.returnConsultationDate || nowIso.slice(0, 10),
        concludedByUserId: user.id || user.userId,
        concludedAt: nowIso,
        updatedAt: nowIso,
      })
      .where(eq(schema.ociEpisodes.id, id));

    let nextEpisode: any = null;
    if (dto.outcomeType === 'PROGRESSAO_OCI' && dto.nextOciDefinitionId) {
      nextEpisode = await this.createEpisode(user, {
        patientId: ep.patientId,
        ociDefinitionId: dto.nextOciDefinitionId,
        requestingHealthCenterId: ep.requestingHealthCenterId,
        cid10Primary: dto.cid10Primary || ep.cid10Primary,
        cid10Secondary: ep.cid10Secondary || undefined,
        clinicalHypothesis: `Progressão da OCI ${ep.protocolNumber}: ${dto.outcomeDetails || ep.clinicalHypothesis}`,
        clinicalJustification: `Progressão diagnóstica originada da OCI ${ep.protocolNumber}. ${dto.counterReferralOrientations}`,
        parentEpisodeId: ep.id,
      });
    }

    const updated = await this.getEpisodeById(id);
    return {
      ...updated,
      nextEpisode,
    };
  }

  /**
   * Painel Kanban NGC: agrupa episódios por etapa da linha de cuidado com semáforo SLA.
   */
  async getKanbanBoard(filters?: {
    executionScope?: string;
    specialtyArea?: string;
    slaSemaphore?: SlaSemaphore;
    search?: string;
  }) {
    const { items, summary } = await this.listEpisodes({
      executionScope: filters?.executionScope,
      specialtyArea: filters?.specialtyArea,
      search: filters?.search,
    });

    const filtered = filters?.slaSemaphore
      ? items.filter((e) => e.sla.semaphore === filters.slaSemaphore)
      : items;

    const columnDefs = [
      { key: 'SOLICITADA', title: 'Solicitadas (NGR)', statuses: ['SOLICITADA', 'DEVOLVIDA'] },
      { key: 'AUTORIZADA', title: 'Autorizadas / Agendar', statuses: ['AUTORIZADA'] },
      { key: 'EM_EXECUCAO', title: '1ª Consulta / Execução', statuses: ['EM_EXECUCAO'] },
      { key: 'AGUARDANDO_EXAMES', title: 'Em Exames', statuses: ['AGUARDANDO_EXAMES'] },
      { key: 'AGUARDANDO_RETORNO', title: 'Aguardando Retorno', statuses: ['AGUARDANDO_RETORNO'] },
      { key: 'PRONTA_FATURAMENTO', title: 'Concluídas / Auditoria APAC', statuses: ['CONCLUIDA', 'PRONTA_FATURAMENTO'] },
      { key: 'FATURADA', title: 'APAC Faturada', statuses: ['FATURADA'] },
    ];

    const columns = columnDefs.map((col) => {
      const colItems = filtered.filter((ep) => col.statuses.includes(ep.status));
      return {
        key: col.key,
        title: col.title,
        count: colItems.length,
        items: colItems,
      };
    });

    return {
      columns,
      summary,
    };
  }

  async listAvailableSlots(filters?: Parameters<OciSchedulingService['listAvailableSlots']>[0]) {
    return this.schedulingService.listAvailableSlots(filters);
  }

  async scheduleEpisodeItem(
    user: any,
    episodeId: string,
    itemId: string,
    dto: ScheduleOciItemDto,
  ) {
    await this.schedulingService.scheduleEpisodeItem(user, episodeId, itemId, dto);
    return this.getEpisodeById(episodeId);
  }

  async recordItemAbsence(episodeId: string, itemId: string, dto: RecordOciAbsenceDto) {
    await this.schedulingService.recordItemAbsence(episodeId, itemId, dto);
    return this.getEpisodeById(episodeId);
  }

  /**
   * Movimentação de status pelo painel Kanban NGC.
   */
  async transitionEpisodeStatus(id: string, dto: TransitionOciStatusDto) {
    const [ep] = await this.db
      .select()
      .from(schema.ociEpisodes)
      .where(eq(schema.ociEpisodes.id, id))
      .limit(1);

    if (!ep) {
      throw new NotFoundException('Episódio OCI não encontrado.');
    }

    if (dto.status === 'FATURADA') {
      throw new BadRequestException(
        'Para faturar a APAC utilize a ação de Auditoria & Fechamento APAC.',
      );
    }

    await this.db
      .update(schema.ociEpisodes)
      .set({
        status: dto.status,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.ociEpisodes.id, id));

    return this.getEpisodeById(id);
  }

  async billEpisodeApac(user: any, id: string, dto: BillOciApacDto) {
    await this.authorizationService.billEpisodeApac(user, id, dto);
    return this.getEpisodeById(id);
  }

  /**
   * Lista Metas PAR cadastradas por competência (AAAA-MM).
   */

  async listParTargets(competency?: string) {
    return this.indicatorsService.listParTargets(competency);
  }

  async upsertParTarget(user: any, dto: UpsertOciParTargetDto) {
    return this.indicatorsService.upsertParTarget(user, dto);
  }

  async getPmaeIndicators(filters?: Parameters<OciIndicatorsService['getPmaeIndicators']>[0]) {
    return this.indicatorsService.getPmaeIndicators(filters);
  }

  async updateEpisode(user: any, id: string, dto: UpdateOciEpisodeDto) {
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
        `Episódios com status "${ep.status}" não podem ser editados.`,
      );
    }

    const incomingApac = dto.apacNumber !== undefined ? dto.apacNumber.trim() : undefined;
    if (incomingApac !== undefined && incomingApac !== (ep.apacNumber || '').trim()) {
      if (incomingApac === '') {
        if (!canManageApacNumber(user)) {
          throw new ForbiddenException(
            'Apenas Regulador, Coordenador de Unidade ou Administrador pode alterar o número da APAC.',
          );
        }
        await this.apacPoolService.releaseApacNumberForEpisode(ep.id, ep.apacNumber);
      } else {
        await this.apacPoolService.assignSpecificApacNumberInternal(user, ep, incomingApac);
      }
    }

    const nowIso = new Date().toISOString();
    await this.db
      .update(schema.ociEpisodes)
      .set({
        requestingHealthCenterId: dto.requestingHealthCenterId ?? ep.requestingHealthCenterId,
        executingHealthCenterId:
          dto.executingHealthCenterId !== undefined
            ? dto.executingHealthCenterId || null
            : ep.executingHealthCenterId,
        executionScope: dto.executionScope ?? ep.executionScope,
        externalExecutingUnitName:
          dto.externalExecutingUnitName !== undefined
            ? dto.externalExecutingUnitName.trim() || null
            : ep.externalExecutingUnitName,
        externalExecutingUnitCnes:
          dto.externalExecutingUnitCnes !== undefined
            ? dto.externalExecutingUnitCnes.trim() || null
            : ep.externalExecutingUnitCnes,
        sisregKey:
          dto.sisregKey !== undefined ? dto.sisregKey.trim() || null : ep.sisregKey,
        cid10Primary:
          dto.cid10Primary !== undefined ? dto.cid10Primary.trim().toUpperCase() : ep.cid10Primary,
        cid10Secondary:
          dto.cid10Secondary !== undefined
            ? dto.cid10Secondary.trim().toUpperCase() || null
            : ep.cid10Secondary,
        cid10Associated:
          dto.cid10Associated !== undefined
            ? dto.cid10Associated.trim().toUpperCase() || null
            : ep.cid10Associated,
        clinicalHypothesis:
          dto.clinicalHypothesis !== undefined
            ? dto.clinicalHypothesis.trim()
            : ep.clinicalHypothesis,
        clinicalJustification:
          dto.clinicalJustification !== undefined
            ? dto.clinicalJustification.trim()
            : ep.clinicalJustification,
        conservativeTreatmentNotes:
          dto.conservativeTreatmentNotes !== undefined
            ? dto.conservativeTreatmentNotes.trim() || null
            : ep.conservativeTreatmentNotes,
        apacNumber:
          incomingApac !== undefined ? incomingApac || null : ep.apacNumber,
        updatedAt: nowIso,
      })
      .where(eq(schema.ociEpisodes.id, id));

    return this.getEpisodeById(id);
  }

  // ============================================================================
  // MÚLTIPLAS AUTORIZAÇÕES NGR (APAC / SISREG / UNIDADE EXTERNA) DINÂMICAS
  // ============================================================================

  async addEpisodeAuthorization(user: any, episodeId: string, dto: UpsertOciAuthorizationDto) {
    await this.authorizationService.addEpisodeAuthorization(user, episodeId, dto);
    return this.getEpisodeById(episodeId);
  }

  async deleteEpisodeAuthorization(user: any, episodeId: string, authId: string) {
    await this.authorizationService.deleteEpisodeAuthorization(user, episodeId, authId);
    return this.getEpisodeById(episodeId);
  }

  // ============================================================================
  // ANEXOS DE EPISÓDIOS OCI (S3 / StorageService)
  // ============================================================================


  async uploadEpisodeAttachment(
    user: any,
    episodeId: string,
    file: Express.Multer.File,
    dto: UploadOciAttachmentDto,
  ) {
    return this.attachmentService.uploadEpisodeAttachment(user, episodeId, file, dto);
  }

  async getEpisodeAttachmentFile(episodeId: string, attachmentId: string) {
    return this.attachmentService.getEpisodeAttachmentFile(episodeId, attachmentId);
  }

  async deleteEpisodeAttachment(user: any, episodeId: string, attachmentId: string) {
    return this.attachmentService.deleteEpisodeAttachment(user, episodeId, attachmentId);
  }

  async assignEpisodeApacNumber(user: any, episodeId: string, dto: AssignOciApacNumberDto) {
    await this.apacPoolService.assignEpisodeApacNumber(user, episodeId, dto);
    return this.getEpisodeById(episodeId);
  }

  async importApacRangeTxt(user: any, file: Express.Multer.File) {
    return this.apacPoolService.importApacRangeTxt(user, file);
  }

  async listApacNumbers(user: any, filters?: Parameters<OciApacPoolService['listApacNumbers']>[1]) {
    return this.apacPoolService.listApacNumbers(user, filters);
  }

  async deleteEpisode(user: any, id: string) {
    const rawProfile = String(user?.activeProfileName || user?.profileName || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const isAdmin = Boolean(
      user?.permissions?.includes('admin:access') || rawProfile.includes('administrador'),
    );

    if (!isAdmin) {
      throw new ForbiddenException(
        'Apenas Administradores podem excluir uma OCI.',
      );
    }

    const [ep] = await this.db
      .select()
      .from(schema.ociEpisodes)
      .where(eq(schema.ociEpisodes.id, id))
      .limit(1);

    if (!ep) {
      throw new NotFoundException('Episódio OCI não encontrado.');
    }

    if (['FATURADA', 'CONCLUIDA'].includes(String(ep.status || '').toUpperCase())) {
      throw new BadRequestException(
        `Não é possível excluir uma OCI com status "${ep.status}" (faturada ou encerrada).`,
      );
    }

    const nowIso = new Date().toISOString();

    // 1. Libera eventuais vagas agendadas vinculadas aos itens da OCI
    const items = await this.db
      .select()
      .from(schema.ociEpisodeItems)
      .where(eq(schema.ociEpisodeItems.episodeId, id));

    const bookedSlotIds = items
      .filter((it) => Boolean(it.scheduleSlotId) && it.status !== 'REALIZADO')
      .map((it) => it.scheduleSlotId as string);

    if (bookedSlotIds.length > 0) {
      await this.db
        .update(schema.scheduleSlots)
        .set({
          status: 'DISPONIVEL',
          patientId: null,
          bookedByUserId: null,
          bookedAt: null,
          updatedAt: nowIso,
        })
        .where(inArray(schema.scheduleSlots.id, bookedSlotIds));
    }

    // 2. Disponibiliza o(s) número(s) de APAC vinculados de volta para a lista oficial
    await this.db
      .update(schema.ociApacNumbers)
      .set({
        status: 'DISPONIVEL',
        episodeId: null,
        assignedByUserId: null,
        assignedAt: null,
      })
      .where(eq(schema.ociApacNumbers.episodeId, id));

    if (ep.apacNumber) {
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
            eq(schema.ociApacNumbers.apacNumber, ep.apacNumber.trim()),
            eq(schema.ociApacNumbers.episodeId, id),
          ),
        );
    }

    // 3. Remove vínculos opcionais em prontuários e episódios filhos antes de excluir
    await this.db
      .update(schema.medicalRecords)
      .set({ ociEpisodeId: null })
      .where(eq(schema.medicalRecords.ociEpisodeId, id));

    await this.db
      .update(schema.ociEpisodes)
      .set({ parentEpisodeId: null })
      .where(eq(schema.ociEpisodes.parentEpisodeId, id));

    // 4. Exclui o episódio (itens, anexos e autorizações removidos via ON DELETE CASCADE)
    await this.db
      .delete(schema.ociEpisodes)
      .where(eq(schema.ociEpisodes.id, id));

    return {
      deleted: true,
      id,
      protocolNumber: ep.protocolNumber,
      releasedApacNumber: ep.apacNumber || null,
    };
  }
}
