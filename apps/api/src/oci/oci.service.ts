import {
  Injectable,
  Inject,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, desc, and, inArray, asc } from 'drizzle-orm';
import * as crypto from 'crypto';
import * as schema from '../database/schema';
import { DATABASE_CONNECTION } from '../database/database.constants';
import { OCI_CATALOG_35 } from './oci-catalog.data';
import {
  AuthorizeOciEpisodeDto,
  ConcludeOciEpisodeDto,
  CreateOciEpisodeDto,
  UpdateOciDefinitionScopeDto,
  UpdateOciEpisodeItemDto,
} from './dto/oci.dto';

export type SlaSemaphore = 'VERDE' | 'AMARELO' | 'VERMELHO';

export function computeEndCompetency(startCompetency: string, validityCompetencies = 2): string {
  const match = /^(\d{4})-(\d{2})$/.exec((startCompetency || '').trim());
  if (!match) {
    throw new BadRequestException('Competência inicial inválida. Utilize o formato AAAA-MM.');
  }
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  if (month < 1 || month > 12) {
    throw new BadRequestException('Mês da competência inválido.');
  }
  const totalMonths = year * 12 + (month - 1) + Math.max(1, validityCompetencies) - 1;
  const endYear = Math.floor(totalMonths / 12);
  const endMonth = (totalMonths % 12) + 1;
  return `${endYear}-${String(endMonth).padStart(2, '0')}`;
}

export function calculateAgeYears(birthDateStr: string, refDate = new Date()): number {
  const birth = new Date(birthDateStr);
  if (Number.isNaN(birth.getTime())) return 0;
  let age = refDate.getFullYear() - birth.getFullYear();
  const monthDiff = refDate.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && refDate.getDate() < birth.getDate())) {
    age--;
  }
  return Math.max(0, age);
}

export function computeSlaInfo(
  createdAtStr: string,
  slaDeadlineDateStr: string,
  slaDays: number,
  status: string,
  now = new Date(),
): { daysElapsed: number; daysRemaining: number; semaphore: SlaSemaphore } {
  const created = new Date(createdAtStr);
  const deadline = new Date(`${slaDeadlineDateStr}T23:59:59`);
  const msPerDay = 1000 * 60 * 60 * 24;
  const daysElapsed = Math.max(0, Math.floor((now.getTime() - created.getTime()) / msPerDay));
  const daysRemaining = Math.ceil((deadline.getTime() - now.getTime()) / msPerDay);

  if (['CONCLUIDA', 'PRONTA_FATURAMENTO', 'FATURADA', 'CANCELADA', 'NEGADA'].includes(status)) {
    return { daysElapsed, daysRemaining, semaphore: 'VERDE' };
  }
  if (daysRemaining < 0) {
    return { daysElapsed, daysRemaining, semaphore: 'VERMELHO' };
  }
  const ratio = slaDays > 0 ? daysElapsed / slaDays : 0;
  if (ratio >= 0.6 || daysRemaining <= 10) {
    return { daysElapsed, daysRemaining, semaphore: 'AMARELO' };
  }
  return { daysElapsed, daysRemaining, semaphore: 'VERDE' };
}

@Injectable()
export class OciService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  /**
   * Garante que o catálogo oficial das 35 OCIs esteja populado mesmo antes do seed manual.
   */
  async ensureCatalogSeeded(): Promise<void> {
    const existing = await this.db
      .select({ id: schema.ociDefinitions.id })
      .from(schema.ociDefinitions)
      .limit(1);

    if (existing.length > 0) return;

    const now = new Date().toISOString();
    for (const item of OCI_CATALOG_35) {
      const defId = crypto.randomUUID();
      await this.db.insert(schema.ociDefinitions).values({
        id: defId,
        sigtapCode: item.sigtapCode,
        formattedCode: item.formattedCode,
        name: item.name,
        specialtyArea: item.specialtyArea,
        defaultExecutionScope: item.defaultExecutionScope,
        slaDays: item.slaDays,
        apacValidityCompetencies: 2,
        minAge: item.minAge,
        maxAge: item.maxAge,
        genderAllowed: item.genderAllowed,
        allowedRequestingCbos: item.allowedRequestingCbos,
        parentOciCodes: item.parentOciCodes,
        sigtapValue: item.sigtapValue,
        clinicalCriteria: item.clinicalCriteria,
        attentionNotes: item.attentionNotes,
        attachNotes: item.attachNotes,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });

      for (let i = 0; i < item.procedures.length; i++) {
        const p = item.procedures[i];
        await this.db.insert(schema.ociDefinitionProcedures).values({
          id: crypto.randomUUID(),
          ociDefinitionId: defId,
          sigtapCode: p.sigtapCode,
          name: p.name,
          category: p.category,
          isMandatory: p.isMandatory,
          maxQuantity: p.maxQuantity ?? 1,
          sortOrder: i + 1,
          createdAt: now,
        });
      }
    }
  }

  async listDefinitions(filters?: {
    specialtyArea?: string;
    scope?: string;
    search?: string;
    onlyActive?: boolean;
  }) {
    await this.ensureCatalogSeeded();

    const defs = await this.db
      .select()
      .from(schema.ociDefinitions)
      .orderBy(asc(schema.ociDefinitions.sigtapCode));

    const procs = await this.db
      .select()
      .from(schema.ociDefinitionProcedures)
      .orderBy(asc(schema.ociDefinitionProcedures.sortOrder));

    const procsByDef = new Map<string, typeof procs>();
    for (const p of procs) {
      const list = procsByDef.get(p.ociDefinitionId) || [];
      list.push(p);
      procsByDef.set(p.ociDefinitionId, list);
    }

    const searchNorm = (filters?.search || '').trim().toLowerCase();

    return defs
      .filter((d) => {
        if (filters?.onlyActive !== false && !d.isActive) return false;
        if (filters?.specialtyArea && d.specialtyArea !== filters.specialtyArea) return false;
        if (filters?.scope && d.defaultExecutionScope !== filters.scope) return false;
        if (
          searchNorm &&
          !d.name.toLowerCase().includes(searchNorm) &&
          !d.sigtapCode.includes(searchNorm) &&
          !d.formattedCode.toLowerCase().includes(searchNorm)
        ) {
          return false;
        }
        return true;
      })
      .map((d) => ({
        ...d,
        procedures: procsByDef.get(d.id) || [],
      }));
  }

  async updateDefinitionScope(user: any, id: string, dto: UpdateOciDefinitionScopeDto) {
    const profileName = user?.activeProfileName || '';
    const isAdmin = Boolean(user?.permissions?.includes('admin:access') || profileName === 'Administrador');
    if (!isAdmin) {
      throw new ForbiddenException('Apenas Administradores podem alterar o escopo de execução das OCIs.');
    }

    const [existing] = await this.db
      .select()
      .from(schema.ociDefinitions)
      .where(eq(schema.ociDefinitions.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Definição de OCI não encontrada.');
    }

    const [updated] = await this.db
      .update(schema.ociDefinitions)
      .set({
        defaultExecutionScope: dto.defaultExecutionScope,
        ...(typeof dto.isActive === 'boolean' ? { isActive: dto.isActive } : {}),
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.ociDefinitions.id, id))
      .returning();

    return updated;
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
        procedureName: proc.name,
        category: proc.category,
        isMandatory: proc.isMandatory,
        quantity: 1,
        status: 'PENDENTE',
        excludeFromBpa: executionScope === 'MUNICIPAL',
        createdAt: nowIso,
        updatedAt: nowIso,
      });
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

    const items = await this.db
      .select()
      .from(schema.ociEpisodeItems)
      .where(eq(schema.ociEpisodeItems.episodeId, ep.id));

    const siblingDefinitions = def
      ? await this.listDefinitions({ specialtyArea: def.specialtyArea })
      : [];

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
      dto.performedAt || (dto.status === 'REALIZADO' ? nowIso.slice(0, 10) : item.performedAt);

    await this.db
      .update(schema.ociEpisodeItems)
      .set({
        status: dto.status,
        performedAt: performedAt || null,
        resultSummary: dto.resultSummary !== undefined ? dto.resultSummary : item.resultSummary,
        quantity: dto.quantity ?? item.quantity,
        updatedAt: nowIso,
      })
      .where(eq(schema.ociEpisodeItems.id, itemId));

    // Atualiza datas e status do episódio automaticamente
    const allItems = await this.db
      .select()
      .from(schema.ociEpisodeItems)
      .where(eq(schema.ociEpisodeItems.episodeId, episodeId));

    let nextStatus = ep.status;
    let firstConsultationDate = ep.firstConsultationDate;

    if (item.category === 'CONSULTA' && dto.status === 'REALIZADO' && !firstConsultationDate) {
      firstConsultationDate = performedAt || nowIso.slice(0, 10);
    }

    if (!['CONCLUIDA', 'PRONTA_FATURAMENTO', 'FATURADA', 'CANCELADA', 'NEGADA'].includes(ep.status)) {
      const anyDone = allItems.some((i) => i.status === 'REALIZADO');
      const mandatoryExamsPending = allItems.some(
        (i) => i.isMandatory && i.category === 'EXAME' && i.status !== 'REALIZADO',
      );
      if (anyDone) {
        nextStatus = mandatoryExamsPending ? 'AGUARDANDO_EXAMES' : 'AGUARDANDO_RETORNO';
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
}
