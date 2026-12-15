import { Injectable, Inject, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, desc, and, inArray, asc, gte, lte } from 'drizzle-orm';
import * as crypto from 'crypto';
import * as schema from '../database/schema';
import { DATABASE_CONNECTION } from '../database/database.constants';
import { UpsertOciParTargetDto } from './dto/oci.dto';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';
import { OciCatalogService } from './oci-catalog.service';
import { calculatePmaeIndicators } from './oci-domain.helpers';

@Injectable()
export class OciIndicatorsService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
    private readonly catalogService: OciCatalogService,
  ) {}

  async listParTargets(competency?: string) {
    await this.catalogService.ensureCatalogSeeded();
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
  async upsertParTarget(user: AuthenticatedUser, dto: UpsertOciParTargetDto) {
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
    await this.catalogService.ensureCatalogSeeded();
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

  // ============================================================================
  // EDIÇÃO DE EPISÓDIO OCI
  // ============================================================================

}
