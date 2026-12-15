import { Injectable, Inject, Optional, NotFoundException, BadRequestException } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../database/schema';
import { eq, ilike, or, and, asc, desc, sql, notInArray, inArray } from 'drizzle-orm';
import * as crypto from 'crypto';
import { IntegraSusService } from '../integra-sus/integra-sus.service';
import { ProcedureQuotasService } from './procedure-quotas.service';

@Injectable()
export class ProceduresService {
  private readonly quotasService: ProcedureQuotasService;

  constructor(
    @Inject('DATABASE_CONNECTION')
    private readonly db: NodePgDatabase<typeof schema>,
    private readonly integraSusService: IntegraSusService,
    @Optional()
    quotasService?: ProcedureQuotasService,
  ) {
    this.quotasService = quotasService ?? new ProcedureQuotasService(db);
  }

  async findAll(params: any) {
    const { page = 1, limit = 50, search = '', includeInactive = 'false', requestingHealthCenterId } = params;

    const conditions = [];
    if (includeInactive !== 'true') {
      conditions.push(eq(schema.procedures.isActive, true));
    }
    if (params.procedureGroupId) {
      conditions.push(eq(schema.procedures.procedureGroupId, params.procedureGroupId));
    }
    if (search) {
      const cleanSearch = search.trim();
      const formattedSearch = cleanSearch.replace(/\./g, '');

      conditions.push(
        or(
          ilike(schema.procedures.name, `%${cleanSearch}%`),
          ilike(schema.procedures.code, `%${cleanSearch}%`),
          sql`REPLACE(${schema.procedures.code}, '.', '') ILIKE ${'%' + formattedSearch + '%'}`
        )
      );
    }

    // Regra da Cota 0 para Unidade Solicitante
    if (requestingHealthCenterId) {
      conditions.push(
        sql`${schema.procedures.id} NOT IN (
          SELECT procedure_id 
          FROM procedure_solicitor_quotas 
          WHERE soliciting_health_center_id = ${requestingHealthCenterId}::uuid 
            AND monthly_quota <= 0
        )`
      );
      // Regra da Cota 0 para o Grupo de Procedimento
      conditions.push(
        sql`${schema.procedures.procedureGroupId} NOT IN (
          SELECT procedure_group_id 
          FROM procedure_group_solicitor_quotas 
          WHERE soliciting_health_center_id = ${requestingHealthCenterId}::uuid 
            AND monthly_quota <= 0
        )`
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const items = await this.db.query.procedures.findMany({
      where: whereClause,
      limit: Number(limit),
      offset: (Number(page) - 1) * Number(limit),
      with: {
        procedureGroup: true,
        preparation: true,
      },
      orderBy: [asc(schema.procedures.name)],
    });

    const allItems = await this.db.query.procedures.findMany({
      where: whereClause,
    });

    return {
      data: items,
      total: allItems.length,
    };
  }

  async findOne(id: string) {
    const item = await this.db.query.procedures.findFirst({
      where: eq(schema.procedures.id, id),
      with: {
        procedureGroup: true,
        variants: true,
        preparation: true,
      }
    });
    if (!item) throw new NotFoundException('Procedure not found');
    return item;
  }

  async create(data: any) {
    const [newItem] = await this.db.insert(schema.procedures)
      .values({
        id: crypto.randomUUID(),
        code: data.code,
        name: data.name,
        procedureGroupId: data.procedureGroupId,
        genderAllowed: data.genderAllowed || 'AMBOS',
        minAge: data.minAge !== undefined ? Number(data.minAge) : 0,
        maxAge: data.maxAge !== undefined ? Number(data.maxAge) : 120,

        requiresRegulation: data.requiresRegulation !== undefined ? Boolean(data.requiresRegulation) : true,
        maxReturns: data.maxReturns !== undefined ? Number(data.maxReturns) : 1,
        requestIntervalDays: data.requestIntervalDays !== undefined ? Number(data.requestIntervalDays) : 30,
        consumptionType: data.consumptionType || 'POR_PACIENTE',
        sigtapValue: data.sigtapValue !== undefined ? String(data.sigtapValue) : '0.00',
        regulatorRespectsQuota: data.regulatorRespectsQuota !== undefined ? Boolean(data.regulatorRespectsQuota) : true,

        viewScheduleFirstTimeDays: data.viewScheduleFirstTimeDays !== undefined ? Number(data.viewScheduleFirstTimeDays) : 10,
        viewScheduleReturnDays: data.viewScheduleReturnDays !== undefined ? Number(data.viewScheduleReturnDays) : 15,
        viewScheduleRegulatorDays: data.viewScheduleRegulatorDays !== undefined ? Number(data.viewScheduleRegulatorDays) : 60,
        viewScheduleAutoDays: data.viewScheduleAutoDays !== undefined ? Number(data.viewScheduleAutoDays) : 30,

        releaseScheduleFirstTimeDays: data.releaseScheduleFirstTimeDays !== undefined ? Number(data.releaseScheduleFirstTimeDays) : 1,
        releaseScheduleReturnDays: data.releaseScheduleReturnDays !== undefined ? Number(data.releaseScheduleReturnDays) : 10,
        releaseScheduleRegulatorDays: data.releaseScheduleRegulatorDays !== undefined ? Number(data.releaseScheduleRegulatorDays) : 0,
        releaseScheduleAutoDays: data.releaseScheduleAutoDays !== undefined ? Number(data.releaseScheduleAutoDays) : 15,

        updatedAt: new Date().toISOString(),
      })
      .returning();
    return newItem;
  }

  async update(id: string, data: any) {
    await this.findOne(id);
    const updateData: any = {
      ...data,
      updatedAt: new Date().toISOString(),
    };
    if (data.minAge !== undefined) updateData.minAge = Number(data.minAge);
    if (data.maxAge !== undefined) updateData.maxAge = Number(data.maxAge);
    if (data.maxReturns !== undefined) updateData.maxReturns = Number(data.maxReturns);
    if (data.requestIntervalDays !== undefined) updateData.requestIntervalDays = Number(data.requestIntervalDays);
    if (data.sigtapValue !== undefined) updateData.sigtapValue = String(data.sigtapValue);
    if (data.viewScheduleFirstTimeDays !== undefined) updateData.viewScheduleFirstTimeDays = Number(data.viewScheduleFirstTimeDays);
    if (data.viewScheduleReturnDays !== undefined) updateData.viewScheduleReturnDays = Number(data.viewScheduleReturnDays);
    if (data.viewScheduleRegulatorDays !== undefined) updateData.viewScheduleRegulatorDays = Number(data.viewScheduleRegulatorDays);
    if (data.viewScheduleAutoDays !== undefined) updateData.viewScheduleAutoDays = Number(data.viewScheduleAutoDays);
    if (data.releaseScheduleFirstTimeDays !== undefined) updateData.releaseScheduleFirstTimeDays = Number(data.releaseScheduleFirstTimeDays);
    if (data.releaseScheduleReturnDays !== undefined) updateData.releaseScheduleReturnDays = Number(data.releaseScheduleReturnDays);
    if (data.releaseScheduleRegulatorDays !== undefined) updateData.releaseScheduleRegulatorDays = Number(data.releaseScheduleRegulatorDays);
    if (data.releaseScheduleAutoDays !== undefined) updateData.releaseScheduleAutoDays = Number(data.releaseScheduleAutoDays);

    const [updated] = await this.db.update(schema.procedures)
      .set(updateData)
      .where(eq(schema.procedures.id, id))
      .returning();
    return updated;
  }

  async remove(id: string) {
    const proc = await this.findOne(id);
    if (proc.procedureGroupId) {
      throw new BadRequestException('Procedimentos vinculados a um grupo não podem ser excluídos, apenas desativados.');
    }
    await this.db.delete(schema.procedures)
      .where(eq(schema.procedures.id, id));
  }

  async toggleActive(id: string) {
    const item = await this.findOne(id);
    const [updated] = await this.db.update(schema.procedures)
      .set({
        isActive: !item.isActive,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.procedures.id, id))
      .returning();
    return updated;
  }

  // --- INTEGRA SUS API ---
  async searchIntegraSus(query: string) {
    return this.integraSusService.searchProcedures(query);
  }

  // --- Preparo de Procedimentos ---
  async getPreparation(procedureId: string) {
    const prep = await this.db.query.procedurePreparations.findFirst({
      where: eq(schema.procedurePreparations.procedureId, procedureId),
    });
    return prep || null;
  }

  async savePreparation(procedureId: string, data: any) {
    await this.findOne(procedureId);
    const existing = await this.getPreparation(procedureId);

    if (existing) {
      const [updated] = await this.db.update(schema.procedurePreparations)
        .set({
          title: data.title || existing.title,
          contentHtml: data.contentHtml || '',
          fastingHours: data.fastingHours !== undefined ? Number(data.fastingHours) : 0,
          requiresCompanion: data.requiresCompanion !== undefined ? Boolean(data.requiresCompanion) : false,
          medicationInstructions: data.medicationInstructions ?? null,
          updatedAt: new Date().toISOString(),
        })
        .where(eq(schema.procedurePreparations.id, existing.id))
        .returning();
      return updated;
    } else {
      const [created] = await this.db.insert(schema.procedurePreparations)
        .values({
          id: crypto.randomUUID(),
          procedureId,
          title: data.title || 'Instruções de Preparo Clínico',
          contentHtml: data.contentHtml || '',
          fastingHours: data.fastingHours !== undefined ? Number(data.fastingHours) : 0,
          requiresCompanion: data.requiresCompanion !== undefined ? Boolean(data.requiresCompanion) : false,
          medicationInstructions: data.medicationInstructions ?? null,
          updatedAt: new Date().toISOString(),
        })
        .returning();
      return created;
    }
  }

  // --- Ofertas da Unidade Executante (Item 2 e 5) ---
  async getExecutingOffers(healthCenterId: string, groupId?: string, includeInactive: boolean = false) {
    return this.quotasService.getExecutingOffers(healthCenterId, groupId, includeInactive);
  }

  async updateExecutingOffer(healthCenterId: string, procedureId: string, monthlyQuantity: number, isOffered: boolean) {
    return this.quotasService.updateExecutingOffer(healthCenterId, procedureId, monthlyQuantity, isOffered);
  }

  async getProcedureQuotasMatrix(executingHealthCenterId: string, procedureId: string) {
    return this.quotasService.getProcedureQuotasMatrix(executingHealthCenterId, procedureId);
  }

  async autoDistributeQuotas(executingHealthCenterId: string, procedureId: string, totalCapacityOverride?: number) {
    return this.quotasService.autoDistributeQuotas(executingHealthCenterId, procedureId, totalCapacityOverride);
  }

  async updateExecutingGroupOffer(
    healthCenterId: string,
    procedureGroupId: string,
    monthlyQuantity: number,
    isOffered: boolean,
    applyToAllProcedures: boolean = false,
  ) {
    return this.quotasService.updateExecutingGroupOffer(
      healthCenterId,
      procedureGroupId,
      monthlyQuantity,
      isOffered,
      applyToAllProcedures,
    );
  }

  async getGroupQuotasMatrix(executingHealthCenterId: string, procedureGroupId: string) {
    return this.quotasService.getGroupQuotasMatrix(executingHealthCenterId, procedureGroupId);
  }

  async autoDistributeGroupQuotas(
    executingHealthCenterId: string,
    procedureGroupId: string,
    totalCapacityOverride?: number,
    applyToAllProcedures: boolean = false,
  ) {
    return this.quotasService.autoDistributeGroupQuotas(
      executingHealthCenterId,
      procedureGroupId,
      totalCapacityOverride,
      applyToAllProcedures,
    );
  }

  async rebalanceGroupQuotas(
    executingHealthCenterId: string,
    procedureGroupId: string,
    changedSolicitingId: string,
    newManualQuota: number,
    applyToAllProcedures: boolean = false,
  ) {
    return this.quotasService.rebalanceGroupQuotas(
      executingHealthCenterId,
      procedureGroupId,
      changedSolicitingId,
      newManualQuota,
      applyToAllProcedures,
    );
  }

  async rebalanceQuotas(
    executingHealthCenterId: string,
    procedureId: string,
    changedSolicitingId: string,
    newManualQuota: number,
  ) {
    return this.quotasService.rebalanceQuotas(executingHealthCenterId, procedureId, changedSolicitingId, newManualQuota);
  }

  async reallocateIdleVacancies(params: Parameters<ProcedureQuotasService['reallocateIdleVacancies']>[0]) {
    return this.quotasService.reallocateIdleVacancies(params);
  }

  async getReallocationHistory(executingHealthCenterId?: string, limit: number = 20) {
    return this.quotasService.getReallocationHistory(executingHealthCenterId, limit);
  }
}
