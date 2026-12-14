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
import * as fs from 'fs';
import * as path from 'path';
import * as schema from '../database/schema';
import { DATABASE_CONNECTION } from '../database/database.constants';
import { StorageService } from '../storage/storage.service';
import { OCI_CATALOG_35, formatSemanticOciProcedureName } from './oci-catalog.data';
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

function normalizeText(value?: string | null): string {
  return (value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

const SPECIALTY_KEYWORDS: Record<string, string[]> = {
  CARDIOLOGIA: ['CARDIOL', '225120'],
  ORTOPEDIA: ['ORTOPED', 'TRAUMATOL', '225270'],
  ONCOLOGIA: ['ONCOL', 'MASTOL', 'UROLOG', 'GASTRO', 'PROCTO', 'GINEC', 'CANCER', '225121'],
  OFTALMOLOGIA: ['OFTALM', '225265'],
  OTORRINOLARINGOLOGIA: ['OTORRIN', '225275'],
  GINECOLOGIA: ['GINEC', 'OBSTETR', '225250'],
};

const EXAM_KEYWORDS_STOPWORDS = new Set([
  'DE', 'DA', 'DO', 'DAS', 'DOS', 'EM', 'NO', 'NA', 'COM', 'SEM', 'POR', 'PARA', 'E', 'OU',
  'COMPATIVEL', 'CID', 'TIPO', 'VIA', 'PELO', 'SISTEMA', 'EXAME', 'EXAMES', 'RECURSOS', 'AVALIACAO',
]);

export function doesSlotMatchOciProcedure(
  slotInfo: {
    procedureCode?: string | null;
    procedureName?: string | null;
    procedureGroupName?: string | null;
    doctorSpecialtyNames?: string[];
    scheduleCbo?: string | null;
    scheduleType?: string | null;
  },
  filter: {
    specialtyArea?: string;
    procedureCode?: string;
    procedureName?: string;
    category?: string;
  },
): boolean {
  const category = (filter.category || '').toUpperCase();
  const specialty = (filter.specialtyArea || '').toUpperCase();
  const haystack = normalizeText(
    [
      slotInfo.procedureName,
      slotInfo.procedureGroupName,
      ...(slotInfo.doctorSpecialtyNames || []),
      slotInfo.scheduleCbo,
    ]
      .filter(Boolean)
      .join(' '),
  );

  // 1. Consultas / Retornos / Teleconsultas: exige correspondência com a especialidade da OCI
  if (['CONSULTA', 'RETORNO', 'TELECONSULTA'].includes(category)) {
    const keywords = SPECIALTY_KEYWORDS[specialty] || (specialty ? [normalizeText(specialty)] : []);
    if (keywords.length === 0) return true;
    return keywords.some((kw) => haystack.includes(kw));
  }

  // 2. Exames: casa por código SIGTAP exato OU por palavras-chave semânticas do exame
  if (category === 'EXAME') {
    const targetCode = (filter.procedureCode || '').replace(/\D/g, '');
    const slotCode = (slotInfo.procedureCode || '').replace(/\D/g, '');
    if (targetCode && slotCode && targetCode === slotCode) {
      return true;
    }

    const procWords = normalizeText(filter.procedureName)
      .replace(/[^A-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !EXAM_KEYWORDS_STOPWORDS.has(w));

    if (procWords.length > 0) {
      // Mapeia abreviações comuns (ex: RADIOGRAFIA -> RX, ULTRASSONOGRAFIA -> USG, ELETROCARDIOGRAMA -> ECG)
      const expanded = new Set(procWords);
      if (procWords.some((w) => w.startsWith('RADIOGRAF'))) expanded.add('RAIO');
      if (procWords.some((w) => w.startsWith('ULTRASSON'))) expanded.add('USG');
      if (procWords.some((w) => w.startsWith('ELETROCARD'))) expanded.add('ECG');
      if (procWords.some((w) => w.startsWith('ECOCARD'))) expanded.add('ECO');
      if (procWords.some((w) => w.startsWith('TOMOGRAF'))) expanded.add('TOMO');
      if (procWords.some((w) => w.startsWith('RESSONANC'))) expanded.add('RESSON');

      return Array.from(expanded).some((kw) => haystack.includes(kw));
    }
  }

  return true;
}

export function calculatePmaeIndicators(input: {
  totalRequested: number;
  totalScheduled: number;
  totalAbsences: number;
  totalCompleted: number;
  totalParPlanned: number;
  totalOfferedSlots: number;
}) {
  const round1 = (n: number) => Math.round(n * 10) / 10;

  // Indicador 1: Taxa de usuários com consultas agendadas a partir das solicitações (%) — Meta > 85%
  const schedulingRate =
    input.totalRequested > 0 ? round1((input.totalScheduled / input.totalRequested) * 100) : 0;

  // Indicador 2: Taxa de absenteísmo nas consultas/procedimentos OCI (%) — Meta < 20%
  const scheduledPlusAbsences = input.totalScheduled + input.totalAbsences;
  const absenteeismRate =
    scheduledPlusAbsences > 0 ? round1((input.totalAbsences / scheduledPlusAbsences) * 100) : 0;

  // Indicador 3: Taxa de sobrecarga / agendamentos acima da capacidade instalada (%) — Meta < 20%
  const overloadExcess = Math.max(0, input.totalScheduled - input.totalOfferedSlots);
  const overloadRate =
    input.totalOfferedSlots > 0
      ? round1((overloadExcess / input.totalOfferedSlots) * 100)
      : 0;

  // Indicador 4: Taxa de alcance da meta de produção PAR (%) — Meta > 85%
  const parAchievementRate =
    input.totalParPlanned > 0 ? round1((input.totalCompleted / input.totalParPlanned) * 100) : 0;

  return {
    schedulingRate: {
      code: 'IND_1',
      title: 'Taxa de Agendamento OCI',
      value: schedulingRate,
      targetText: '> 85%',
      isWithinTarget: input.totalRequested === 0 ? true : schedulingRate >= 85,
      numerator: input.totalScheduled,
      denominator: input.totalRequested,
      periodicity: 'Mensal',
    },
    absenteeismRate: {
      code: 'IND_2',
      title: 'Taxa de Absenteísmo OCI',
      value: absenteeismRate,
      targetText: '< 20%',
      isWithinTarget: scheduledPlusAbsences === 0 ? true : absenteeismRate < 20,
      numerator: input.totalAbsences,
      denominator: scheduledPlusAbsences,
      periodicity: 'Mensal',
    },
    overloadRate: {
      code: 'IND_3',
      title: 'Taxa de Sobrecarga (Acima da Capacidade)',
      value: overloadRate,
      targetText: '< 20%',
      isWithinTarget: input.totalOfferedSlots === 0 ? true : overloadRate < 20,
      numerator: overloadExcess,
      denominator: input.totalOfferedSlots,
      periodicity: 'Mensal',
    },
    parAchievementRate: {
      code: 'IND_4',
      title: 'Alcance da Meta de Produção PAR',
      value: parAchievementRate,
      targetText: '> 85%',
      isWithinTarget: input.totalParPlanned === 0 ? true : parAchievementRate >= 85,
      numerator: input.totalCompleted,
      denominator: input.totalParPlanned,
      periodicity: 'Trimestral / Mensal',
    },
  };
}

export function isEpisodeLocked(status: string): boolean {
  return ['FATURADA', 'CANCELADA', 'EXPIRADA', 'NEGADA'].includes(String(status || '').toUpperCase());
}

export function canManageApacNumber(user: any): boolean {
  const rawProfile = String(user?.activeProfileName || user?.profileName || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  const permissions: string[] = Array.isArray(user?.permissions) ? user.permissions : [];
  return (
    permissions.includes('admin:access') ||
    rawProfile.includes('administrador') ||
    rawProfile.includes('regulador') ||
    rawProfile.includes('coordenador')
  );
}

export interface ParsedApacRangeTxt {
  unitName: string | null;
  officeNumber: string | null;
  sequenceName: string | null;
  rangeStart: string | null;
  rangeEnd: string | null;
  numbers: Array<{ apacNumber: string; numericSequence: string }>;
}

/**
 * Faz o parse do arquivo .txt oficial da NUPRO/SES-PB de distribuição de numeração APAC-OCI.
 * Extrai metadados do cabeçalho e todos os números (XXXXXXXXXXXX-D) abaixo da linha "faixa de X ate Y".
 */
export function parseApacRangeTxt(content: string): ParsedApacRangeTxt {
  const lines = String(content || '')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((line) => line.trim());

  let unitName: string | null = null;
  let officeNumber: string | null = null;
  let sequenceName: string | null = null;
  let rangeStart: string | null = null;
  let rangeEnd: string | null = null;
  let rangeLineIndex = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;

    const norm = line
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();

    if (!unitName && norm.startsWith('unidade:')) {
      unitName = line.slice(line.indexOf(':') + 1).trim() || null;
    } else if (!officeNumber && (norm.startsWith('no oficio:') || norm.startsWith('n° oficio:') || norm.startsWith('nº oficio:') || norm.includes('oficio:'))) {
      officeNumber = line.slice(line.indexOf(':') + 1).trim() || null;
    } else if (!sequenceName && norm.includes('sequencia distribuida:')) {
      sequenceName = line.slice(line.indexOf(':') + 1).trim() || null;
    }

    const faixaMatch = norm.match(/faixa\s+de\s+(\d{8,15})\s+ate\s+(\d{8,15})/);
    if (faixaMatch) {
      rangeStart = faixaMatch[1];
      rangeEnd = faixaMatch[2];
      rangeLineIndex = i;
      break;
    }
  }

  const startIdx = rangeLineIndex >= 0 ? rangeLineIndex + 1 : 0;
  const seen = new Set<string>();
  const numbers: Array<{ apacNumber: string; numericSequence: string }> = [];

  for (let i = startIdx; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/^(\d{12})-(\d)$/);
    if (!match) continue;
    const apacNumber = `${match[1]}-${match[2]}`;
    if (seen.has(apacNumber)) continue;
    seen.add(apacNumber);
    numbers.push({
      apacNumber,
      numericSequence: match[1].padStart(12, '0'),
    });
  }

  if (!rangeStart && numbers.length > 0) {
    rangeStart = numbers[0].numericSequence;
    rangeEnd = numbers[numbers.length - 1].numericSequence;
  }

  return {
    unitName,
    officeNumber,
    sequenceName,
    rangeStart,
    rangeEnd,
    numbers,
  };
}

@Injectable()
export class OciService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
    @Optional()
    private readonly storageService?: StorageService,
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
          name: formatSemanticOciProcedureName(p.name, item.specialtyArea, p.category),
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
        procedures: (procsByDef.get(d.id) || []).map((p) => ({
          ...p,
          name: formatSemanticOciProcedureName(p.name, d.specialtyArea, p.category),
        })),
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
      await this.tryAllocateNextApacNumber(episodeId, user.id || user.userId);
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
      await this.assignSpecificApacNumberInternal(user, ep, incomingApac);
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

  /**
   * Lista vagas disponíveis nas escalas (schedule_slots) para Agendamento Coordenado (Combo OCI),
   * filtrando estritamente pelo procedimento/especialidade da OCI (a menos que showAll=true).
   */
  async listAvailableSlots(filters?: {
    dateFrom?: string;
    dateTo?: string;
    executingHealthCenterId?: string;
    search?: string;
    specialtyArea?: string;
    procedureCode?: string;
    procedureName?: string;
    category?: string;
    showAll?: boolean;
  }) {
    const today = new Date().toISOString().slice(0, 10);
    const dateFrom = filters?.dateFrom || today;
    const dateTo =
      filters?.dateTo ||
      new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const slots = await this.db
      .select()
      .from(schema.scheduleSlots)
      .where(
        and(
          eq(schema.scheduleSlots.status, 'DISPONIVEL'),
          gte(schema.scheduleSlots.date, dateFrom),
          lte(schema.scheduleSlots.date, dateTo),
        ),
      )
      .orderBy(asc(schema.scheduleSlots.date), asc(schema.scheduleSlots.time))
      .limit(300);

    if (slots.length === 0) return [];

    const schedIds = [...new Set(slots.map((s) => s.scheduleId))];
    const schedules = await this.db
      .select()
      .from(schema.schedules)
      .where(inArray(schema.schedules.id, schedIds));

    const hcIds = [...new Set(schedules.map((s) => s.executingHealthCenterId))];
    const docIds = [...new Set(schedules.map((s) => s.doctorId))];
    const procIds = [...new Set(schedules.map((s) => s.procedureId).filter(Boolean) as string[])];
    const groupIds = [
      ...new Set(schedules.map((s) => s.procedureGroupId).filter(Boolean) as string[]),
    ];

    const [hcs, docs, procs, groups, docSpecs] = await Promise.all([
      hcIds.length
        ? this.db.select().from(schema.healthCenters).where(inArray(schema.healthCenters.id, hcIds))
        : Promise.resolve([]),
      docIds.length
        ? this.db.select().from(schema.doctors).where(inArray(schema.doctors.id, docIds))
        : Promise.resolve([]),
      procIds.length
        ? this.db.select().from(schema.procedures).where(inArray(schema.procedures.id, procIds))
        : Promise.resolve([]),
      groupIds.length
        ? this.db
            .select()
            .from(schema.procedureGroups)
            .where(inArray(schema.procedureGroups.id, groupIds))
        : Promise.resolve([]),
      docIds.length
        ? this.db
            .select()
            .from(schema.doctorSpecialties)
            .where(inArray(schema.doctorSpecialties.doctorId, docIds))
        : Promise.resolve([]),
    ]);

    const docUserIds = [...new Set(docs.map((d) => d.userId))];
    const specIds = [...new Set(docSpecs.map((ds) => ds.specialtyId))];
    const [docUsers, specs] = await Promise.all([
      docUserIds.length
        ? this.db.select().from(schema.users).where(inArray(schema.users.id, docUserIds))
        : Promise.resolve([]),
      specIds.length
        ? this.db.select().from(schema.specialties).where(inArray(schema.specialties.id, specIds))
        : Promise.resolve([]),
    ]);

    const schedMap = new Map(schedules.map((s) => [s.id, s]));
    const hcMap = new Map(hcs.map((h) => [h.id, h]));
    const docMap = new Map(docs.map((d) => [d.id, d]));
    const userMap = new Map(docUsers.map((u) => [u.id, u]));
    const procMap = new Map(procs.map((p) => [p.id, p]));
    const groupMap = new Map(groups.map((g) => [g.id, g]));
    const specMap = new Map(specs.map((s) => [s.id, s]));

    const specsByDoctor = new Map<string, string[]>();
    for (const ds of docSpecs) {
      const sp = specMap.get(ds.specialtyId);
      if (!sp) continue;
      const list = specsByDoctor.get(ds.doctorId) || [];
      list.push(sp.name);
      specsByDoctor.set(ds.doctorId, list);
    }

    const searchNorm = (filters?.search || '').trim().toLowerCase();

    return slots
      .map((slot) => {
        const sched = schedMap.get(slot.scheduleId);
        if (!sched || !sched.isActive) return null;
        if (
          filters?.executingHealthCenterId &&
          sched.executingHealthCenterId !== filters.executingHealthCenterId
        ) {
          return null;
        }
        const hc = hcMap.get(sched.executingHealthCenterId);
        const doc = docMap.get(sched.doctorId);
        const docUser = doc ? userMap.get(doc.userId) : null;
        const proc = sched.procedureId ? procMap.get(sched.procedureId) : null;
        const group = sched.procedureGroupId ? groupMap.get(sched.procedureGroupId) : null;
        const doctorSpecialtyNames = specsByDoctor.get(sched.doctorId) || [];

        if (!filters?.showAll && (filters?.specialtyArea || filters?.procedureName || filters?.category)) {
          const matched = doesSlotMatchOciProcedure(
            {
              procedureCode: proc?.code,
              procedureName: proc?.name,
              procedureGroupName: group?.name,
              doctorSpecialtyNames,
              scheduleCbo: sched.cbo,
              scheduleType: sched.scheduleType,
            },
            {
              specialtyArea: filters.specialtyArea,
              procedureCode: filters.procedureCode,
              procedureName: filters.procedureName,
              category: filters.category,
            },
          );
          if (!matched) return null;
        }

        const row = {
          id: slot.id,
          scheduleId: slot.scheduleId,
          date: slot.date,
          time: slot.time,
          slotType: slot.slotType,
          executingHealthCenterId: sched.executingHealthCenterId,
          executingUnitName: hc?.name || 'Unidade Executante',
          doctorName: docUser?.name || 'Profissional',
          procedureName: proc?.name || group?.name || sched.scheduleType,
          procedureCode: proc?.code || null,
        };

        if (searchNorm) {
          const hay = `${row.executingUnitName} ${row.doctorName} ${row.procedureName} ${row.date}`
            .toLowerCase();
          if (!hay.includes(searchNorm)) return null;
        }
        return row;
      })
      .filter(Boolean);
  }

  /**
   * Agendamento Coordenado (Combo NGC): vincula vaga real de schedule_slots ou data/local manual ao item da OCI.
   */
  async scheduleEpisodeItem(
    user: any,
    episodeId: string,
    itemId: string,
    dto: ScheduleOciItemDto,
  ) {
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
    let scheduledDate = dto.scheduledDate || item.scheduledDate || null;
    let scheduledTime = dto.scheduledTime || item.scheduledTime || null;
    let executingUnitName = dto.executingUnitName?.trim() || item.executingUnitName || null;
    let scheduleSlotId: string | null = item.scheduleSlotId || null;

    if (dto.scheduleSlotId) {
      const [slot] = await this.db
        .select()
        .from(schema.scheduleSlots)
        .where(eq(schema.scheduleSlots.id, dto.scheduleSlotId))
        .limit(1);

      if (!slot) {
        throw new NotFoundException('Horário da agenda (slot) não encontrado.');
      }
      if (slot.status !== 'DISPONIVEL' && slot.id !== item.scheduleSlotId) {
        throw new BadRequestException('O horário selecionado não está mais disponível.');
      }

      // Libera slot anterior se o item estiver sendo remarcado
      if (item.scheduleSlotId && item.scheduleSlotId !== slot.id) {
        await this.db
          .update(schema.scheduleSlots)
          .set({
            status: 'DISPONIVEL',
            patientId: null,
            bookedByUserId: null,
            bookedAt: null,
            updatedAt: nowIso,
          })
          .where(eq(schema.scheduleSlots.id, item.scheduleSlotId));
      }

      // Reserva o novo slot
      await this.db
        .update(schema.scheduleSlots)
        .set({
          status: 'AGENDADO',
          patientId: ep.patientId,
          bookedByUserId: user.id || user.userId,
          bookedAt: nowIso,
          updatedAt: nowIso,
        })
        .where(eq(schema.scheduleSlots.id, slot.id));

      const [sched] = await this.db
        .select()
        .from(schema.schedules)
        .where(eq(schema.schedules.id, slot.scheduleId))
        .limit(1);

      if (sched && !executingUnitName) {
        const [hc] = await this.db
          .select()
          .from(schema.healthCenters)
          .where(eq(schema.healthCenters.id, sched.executingHealthCenterId))
          .limit(1);
        executingUnitName = hc?.name || executingUnitName;
      }

      scheduleSlotId = slot.id;
      scheduledDate = slot.date;
      scheduledTime = slot.time;
    }

    if (!scheduledDate) {
      throw new BadRequestException(
        'Informe uma vaga da agenda ou uma data de agendamento (YYYY-MM-DD).',
      );
    }

    await this.db
      .update(schema.ociEpisodeItems)
      .set({
        status: 'AGENDADO',
        scheduleSlotId,
        scheduledDate,
        scheduledTime,
        executingUnitName,
        preparationNotes:
          dto.preparationNotes !== undefined ? dto.preparationNotes.trim() : item.preparationNotes,
        updatedAt: nowIso,
      })
      .where(eq(schema.ociEpisodeItems.id, itemId));

    // Avança status de AUTORIZADA -> EM_EXECUCAO ao agendar o primeiro item
    if (ep.status === 'AUTORIZADA') {
      await this.db
        .update(schema.ociEpisodes)
        .set({
          status: 'EM_EXECUCAO',
          updatedAt: nowIso,
        })
        .where(eq(schema.ociEpisodes.id, episodeId));
    }

    return this.getEpisodeById(episodeId);
  }

  /**
   * Registra falta/absenteísmo do paciente em um procedimento da OCI, liberando o slot na agenda.
   */
  async recordItemAbsence(episodeId: string, itemId: string, dto: RecordOciAbsenceDto) {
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

    // Libera vaga vinculada para evitar desperdício na escala
    if (item.scheduleSlotId) {
      await this.db
        .update(schema.scheduleSlots)
        .set({
          status: 'DISPONIVEL',
          patientId: null,
          bookedByUserId: null,
          bookedAt: null,
          updatedAt: nowIso,
        })
        .where(eq(schema.scheduleSlots.id, item.scheduleSlotId));
    }

    await this.db
      .update(schema.ociEpisodeItems)
      .set({
        status: 'FALTA',
        scheduleSlotId: null,
        absenceCount: (item.absenceCount || 0) + 1,
        lastAbsenceReason: dto.reason?.trim() || 'Paciente não compareceu ao agendamento.',
        updatedAt: nowIso,
      })
      .where(eq(schema.ociEpisodeItems.id, itemId));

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

  /**
   * Auditoria e Fechamento de Faturamento APAC (PRONTA_FATURAMENTO -> FATURADA).
   */
  async billEpisodeApac(user: any, id: string, dto: BillOciApacDto) {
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

    return this.getEpisodeById(id);
  }

  /**
   * Lista Metas PAR cadastradas por competência (AAAA-MM).
   */
  async listParTargets(competency?: string) {
    await this.ensureCatalogSeeded();
    const cleanComp =
      competency && /^\d{4}-\d{2}$/.test(competency.trim())
        ? competency.trim()
        : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

    const [defs, targets] = await Promise.all([
      this.db
        .select()
        .from(schema.ociDefinitions)
        .orderBy(asc(schema.ociDefinitions.sigtapCode)),
      this.db
        .select()
        .from(schema.ociParTargets)
        .where(eq(schema.ociParTargets.competency, cleanComp)),
    ]);

    const targetMap = new Map(targets.map((t) => [t.ociDefinitionId, t]));

    // Ordena as OCIs Municipais primeiro para agilizar gestão de São Bento
    const sortedDefs = [...defs].sort((a, b) => {
      if (a.defaultExecutionScope !== b.defaultExecutionScope) {
        return a.defaultExecutionScope === 'MUNICIPAL' ? -1 : 1;
      }
      return a.sigtapCode.localeCompare(b.sigtapCode);
    });

    return {
      competency: cleanComp,
      items: sortedDefs.map((d) => {
        const t = targetMap.get(d.id);
        return {
          ociDefinitionId: d.id,
          sigtapCode: d.sigtapCode,
          formattedCode: d.formattedCode,
          name: d.name,
          specialtyArea: d.specialtyArea,
          defaultExecutionScope: d.defaultExecutionScope,
          sigtapValue: d.sigtapValue,
          targetId: t?.id || null,
          competency: cleanComp,
          plannedQuantity: t?.plannedQuantity ?? 0,
          offeredSlots: t?.offeredSlots ?? 0,
          plannedBudget: t?.plannedBudget ?? '0.00',
          notes: t?.notes ?? null,
        };
      }),
    };
  }

  /**
   * Cadastra ou atualiza a Meta PAR e Capacidade Ofertada de uma OCI para uma competência.
   */
  async upsertParTarget(user: any, dto: UpsertOciParTargetDto) {
    if (!/^\d{4}-\d{2}$/.test((dto.competency || '').trim())) {
      throw new BadRequestException('Competência inválida. Utilize o formato AAAA-MM.');
    }

    const [def] = await this.db
      .select()
      .from(schema.ociDefinitions)
      .where(eq(schema.ociDefinitions.id, dto.ociDefinitionId))
      .limit(1);

    if (!def) {
      throw new NotFoundException('Definição de OCI não encontrada.');
    }

    const cleanComp = dto.competency.trim();
    const nowIso = new Date().toISOString();
    const unitVal = parseFloat(String(def.sigtapValue || '0')) || 0;
    const computedBudget =
      dto.plannedBudget !== undefined
        ? dto.plannedBudget
        : (unitVal * dto.plannedQuantity).toFixed(2);

    const [existing] = await this.db
      .select()
      .from(schema.ociParTargets)
      .where(
        and(
          eq(schema.ociParTargets.ociDefinitionId, dto.ociDefinitionId),
          eq(schema.ociParTargets.competency, cleanComp),
        ),
      )
      .limit(1);

    if (existing) {
      const [updated] = await this.db
        .update(schema.ociParTargets)
        .set({
          plannedQuantity: dto.plannedQuantity,
          offeredSlots: dto.offeredSlots,
          plannedBudget: computedBudget,
          notes: dto.notes?.trim() || null,
          updatedAt: nowIso,
        })
        .where(eq(schema.ociParTargets.id, existing.id))
        .returning();
      return updated;
    }

    const [created] = await this.db
      .insert(schema.ociParTargets)
      .values({
        id: crypto.randomUUID(),
        ociDefinitionId: dto.ociDefinitionId,
        competency: cleanComp,
        plannedQuantity: dto.plannedQuantity,
        offeredSlots: dto.offeredSlots,
        plannedBudget: computedBudget,
        notes: dto.notes?.trim() || null,
        createdByUserId: user?.id || user?.userId || null,
        createdAt: nowIso,
        updatedAt: nowIso,
      })
      .returning();

    return created;
  }

  /**
   * Dashboard dos 4 Indicadores Oficiais SES/PB (PMAE) + Lead Time (30d/60d) + Desfechos.
   */
  async getPmaeIndicators(filters?: {
    competency?: string;
    executionScope?: string;
    specialtyArea?: string;
  }) {
    await this.ensureCatalogSeeded();
    const cleanComp =
      filters?.competency && /^\d{4}-\d{2}$/.test(filters.competency.trim())
        ? filters.competency.trim()
        : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

    const [defs, allEpisodes, allItems, targets] = await Promise.all([
      this.db.select().from(schema.ociDefinitions),
      this.db.select().from(schema.ociEpisodes),
      this.db.select().from(schema.ociEpisodeItems),
      this.db
        .select()
        .from(schema.ociParTargets)
        .where(eq(schema.ociParTargets.competency, cleanComp)),
    ]);

    const defMap = new Map(defs.map((d) => [d.id, d]));
    const targetMap = new Map(targets.map((t) => [t.ociDefinitionId, t]));
    const itemsByEp = new Map<string, typeof allItems>();
    for (const it of allItems) {
      const list = itemsByEp.get(it.episodeId) || [];
      list.push(it);
      itemsByEp.set(it.episodeId, list);
    }

    // Filtra episódios criados ou concluídos/faturados na competência selecionada
    const filteredEpisodes = allEpisodes.filter((ep) => {
      const def = defMap.get(ep.ociDefinitionId);
      if (filters?.executionScope && ep.executionScope !== filters.executionScope) return false;
      if (filters?.specialtyArea && def?.specialtyArea !== filters.specialtyArea) return false;
      const inComp =
        ep.createdAt.startsWith(cleanComp) ||
        (ep.concludedAt && ep.concludedAt.startsWith(cleanComp)) ||
        ep.billingCompetency === cleanComp ||
        ep.apacStartCompetency === cleanComp;
      return inComp;
    });

    const filteredTargets = targets.filter((t) => {
      const def = defMap.get(t.ociDefinitionId);
      if (!def) return false;
      if (filters?.executionScope && def.defaultExecutionScope !== filters.executionScope) {
        return false;
      }
      if (filters?.specialtyArea && def.specialtyArea !== filters.specialtyArea) return false;
      return true;
    });

    const scheduledStatuses = new Set([
      'EM_EXECUCAO',
      'AGUARDANDO_EXAMES',
      'AGUARDANDO_RETORNO',
      'CONCLUIDA',
      'PRONTA_FATURAMENTO',
      'FATURADA',
    ]);
    const completedStatuses = new Set(['CONCLUIDA', 'PRONTA_FATURAMENTO', 'FATURADA']);

    let totalRequested = 0;
    let totalScheduled = 0;
    let totalAbsences = 0;
    let totalCompleted = 0;
    let municipalCount = 0;
    let regionalCount = 0;

    const leadTimesAll: number[] = [];
    const leadTimesOnco: number[] = [];
    const leadTimesOther: number[] = [];
    let withinSlaCount = 0;

    const outcomes: Record<string, number> = {
      ALTA_APS: 0,
      PROGRESSAO_OCI: 0,
      CIRURGICO: 0,
      PARAIBA_CONTRA_CANCER: 0,
      AMBULATORIO_ESPECIALIZADO: 0,
      OUTRO: 0,
    };

    const byDefStats = new Map<
      string,
      {
        requested: number;
        scheduled: number;
        absences: number;
        completed: number;
        leadDays: number[];
      }
    >();

    for (const ep of filteredEpisodes) {
      const def = defMap.get(ep.ociDefinitionId);
      const epItems = itemsByEp.get(ep.id) || [];
      const hasScheduledItem = epItems.some(
        (i) => i.status === 'AGENDADO' || i.status === 'REALIZADO',
      );
      const epAbsences = epItems.reduce((acc, i) => acc + (i.absenceCount || 0), 0);

      totalRequested++;
      if (ep.executionScope === 'MUNICIPAL') municipalCount++;
      else regionalCount++;

      const isScheduled = scheduledStatuses.has(ep.status) || hasScheduledItem;
      if (isScheduled) totalScheduled++;
      totalAbsences += epAbsences;

      const isCompleted = completedStatuses.has(ep.status);
      if (isCompleted) totalCompleted++;

      if (ep.outcomeType && outcomes[ep.outcomeType] !== undefined) {
        outcomes[ep.outcomeType]++;
      }

      const bucket = byDefStats.get(ep.ociDefinitionId) || {
        requested: 0,
        scheduled: 0,
        absences: 0,
        completed: 0,
        leadDays: [],
      };
      bucket.requested++;
      if (isScheduled) bucket.scheduled++;
      bucket.absences += epAbsences;
      if (isCompleted) bucket.completed++;

      if (isCompleted && ep.concludedAt) {
        const diffDays = Math.max(
          0,
          Math.round(
            (new Date(ep.concludedAt).getTime() - new Date(ep.createdAt).getTime()) /
              (1000 * 60 * 60 * 24),
          ),
        );
        leadTimesAll.push(diffDays);
        bucket.leadDays.push(diffDays);
        const slaLimit = def?.slaDays || 60;
        if (diffDays <= slaLimit) withinSlaCount++;
        if (def?.specialtyArea === 'ONCOLOGIA') leadTimesOnco.push(diffDays);
        else leadTimesOther.push(diffDays);
      }

      byDefStats.set(ep.ociDefinitionId, bucket);
    }

    const totalParPlanned = filteredTargets.reduce((acc, t) => acc + (t.plannedQuantity || 0), 0);
    const totalOfferedSlots = filteredTargets.reduce((acc, t) => acc + (t.offeredSlots || 0), 0);

    const indicators = calculatePmaeIndicators({
      totalRequested,
      totalScheduled,
      totalAbsences,
      totalCompleted,
      totalParPlanned,
      totalOfferedSlots,
    });

    const avg = (arr: number[]) =>
      arr.length > 0 ? Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10 : 0;

    // Monta breakdown por OCI (todas que possuem episódio OU meta PAR na competência + as 3 municipais)
    const breakdownDefIds = new Set<string>([
      ...byDefStats.keys(),
      ...filteredTargets.map((t) => t.ociDefinitionId),
      ...defs
        .filter(
          (d) =>
            d.defaultExecutionScope === 'MUNICIPAL' &&
            (!filters?.executionScope || d.defaultExecutionScope === filters.executionScope) &&
            (!filters?.specialtyArea || d.specialtyArea === filters.specialtyArea),
        )
        .map((d) => d.id),
    ]);

    const byOci = Array.from(breakdownDefIds)
      .map((defId) => {
        const def = defMap.get(defId);
        if (!def) return null;
        const st = byDefStats.get(defId) || {
          requested: 0,
          scheduled: 0,
          absences: 0,
          completed: 0,
          leadDays: [],
        };
        const target = targetMap.get(defId);
        const planned = target?.plannedQuantity ?? 0;
        const offered = target?.offeredSlots ?? 0;
        const parPct = planned > 0 ? Math.round((st.completed / planned) * 1000) / 10 : 0;

        return {
          ociDefinitionId: def.id,
          formattedCode: def.formattedCode,
          name: def.name,
          specialtyArea: def.specialtyArea,
          executionScope: def.defaultExecutionScope,
          slaDays: def.slaDays,
          requested: st.requested,
          scheduled: st.scheduled,
          absences: st.absences,
          completed: st.completed,
          plannedQuantity: planned,
          offeredSlots: offered,
          parAchievementPct: parPct,
          avgLeadTimeDays: avg(st.leadDays),
        };
      })
      .filter(Boolean)
      .sort((a: any, b: any) => {
        if (a.executionScope !== b.executionScope) {
          return a.executionScope === 'MUNICIPAL' ? -1 : 1;
        }
        return a.formattedCode.localeCompare(b.formattedCode);
      });

    return {
      competency: cleanComp,
      indicators,
      leadTime: {
        overallAvgDays: avg(leadTimesAll),
        oncologyAvgDays: avg(leadTimesOnco),
        otherSpecialtiesAvgDays: avg(leadTimesOther),
        withinSlaRate:
          leadTimesAll.length > 0
            ? Math.round((withinSlaCount / leadTimesAll.length) * 1000) / 10
            : 100,
        concludedCount: leadTimesAll.length,
      },
      scopeBreakdown: {
        municipal: municipalCount,
        regional: regionalCount,
        total: totalRequested,
      },
      outcomes,
      byOci,
    };
  }

  private readonly flowDocsCatalog = [
    {
      slug: 'fluxo-oci',
      title: 'Gestão de Ofertas de Cuidados Integrados (OCIs)',
      category: 'PMAE / Regulação',
      summary:
        'Fluxo operacional completo das OCIs (execução municipal e referência regional), papéis envolvidos, documentos em A4 e indicadores oficiais da SES/PB.',
      slideCount: 14,
      filename: 'apresentacao-oci-sinpep.html',
      allowedProfileKeywords: [
        'administrador',
        'solicitante',
        'regulador',
        'coordenador',
        'medico',
        'recepcionista',
      ],
    },
  ];

  private canAccessFlowDoc(user: any, allowedProfileKeywords: string[]): boolean {
    const rawProfile = String(user?.activeProfileName || user?.profileName || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const permissions: string[] = Array.isArray(user?.permissions) ? user.permissions : [];
    return (
      permissions.includes('admin:access') ||
      allowedProfileKeywords.some((kw) => rawProfile.includes(kw))
    );
  }

  listFlowDocs(user: any) {
    return this.flowDocsCatalog
      .filter((doc) => this.canAccessFlowDoc(user, doc.allowedProfileKeywords))
      .map(({ filename: _f, allowedProfileKeywords: _p, ...publicDoc }) => publicDoc);
  }

  getFlowDocHtml(user: any, slug: string): string {
    const doc = this.flowDocsCatalog.find((d) => d.slug === slug);
    if (!doc) {
      throw new NotFoundException('Apresentação de fluxo não encontrada.');
    }

    if (!this.canAccessFlowDoc(user, doc.allowedProfileKeywords)) {
      throw new ForbiddenException(
        'Seu perfil não possui permissão para acessar esta documentação.',
      );
    }

    const candidates = [
      path.resolve(process.cwd(), 'docs', doc.filename),
      path.resolve(process.cwd(), 'apps/api/docs', doc.filename),
      path.resolve(__dirname, '../../docs', doc.filename),
      path.resolve(__dirname, '../../../docs', doc.filename),
    ];

    const filePath = candidates.find((candidate) => fs.existsSync(candidate));
    if (!filePath) {
      throw new NotFoundException('Arquivo da apresentação não encontrado.');
    }

    return fs.readFileSync(filePath, 'utf-8');
  }

  getPresentationHtml(user: any): string {
    return this.getFlowDocHtml(user, 'fluxo-oci');
  }

  // ============================================================================
  // EDIÇÃO DE EPISÓDIO OCI
  // ============================================================================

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
        await this.releaseApacNumberForEpisode(ep.id, ep.apacNumber);
      } else {
        await this.assignSpecificApacNumberInternal(user, ep, incomingApac);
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
      await this.assignSpecificApacNumberInternal(user, ep, incomingApac);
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

    return this.getEpisodeById(episodeId);
  }

  async deleteEpisodeAuthorization(user: any, episodeId: string, authId: string) {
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

  async deleteEpisodeAttachment(user: any, episodeId: string, attachmentId: string) {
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

  private async tryAllocateNextApacNumber(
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

  private async releaseApacNumberForEpisode(episodeId: string, oldApacNumber?: string | null) {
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

  private async assignSpecificApacNumberInternal(
    user: any,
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

  async assignEpisodeApacNumber(user: any, episodeId: string, dto: AssignOciApacNumberDto) {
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
      return this.getEpisodeById(episodeId);
    }

    const validated = await this.assignSpecificApacNumberInternal(user, ep, requested);
    await this.db
      .update(schema.ociEpisodes)
      .set({
        apacNumber: validated,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.ociEpisodes.id, episodeId));

    return this.getEpisodeById(episodeId);
  }

  async importApacRangeTxt(user: any, file: Express.Multer.File) {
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

  async listApacNumbers(user: any, filters?: { status?: string; search?: string; limit?: number }) {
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
