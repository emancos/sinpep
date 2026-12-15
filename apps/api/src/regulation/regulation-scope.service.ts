import { Injectable, Inject, ForbiddenException, BadRequestException } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, and, inArray, desc } from 'drizzle-orm';
import * as crypto from 'crypto';
import * as schema from '../database';
import { DATABASE_CONNECTION } from '../database/database.constants';

@Injectable()
export class RegulationScopeService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async checkRegulatorScope(user: any, activeHealthCenterId?: string) {
    if (!user) {
      return { isUnlimited: false, targetCenterId: null, offeredProcedureIds: [], offeredGroupIds: [] };
    }

    const isAdmin =
      user.profile?.name === 'Administrador' ||
      user.profile?.profilePermissions?.some((pp: any) => pp.permission?.name === 'admin:access') ||
      user.userProfiles?.some(
        (up: any) =>
          up.profile?.name === 'Administrador' ||
          up.profile?.profilePermissions?.some((pp: any) => pp.permission?.name === 'admin:access'),
      );

    if (isAdmin || user.isMunicipalRegulator) {
      return { isUnlimited: true, targetCenterId: null, offeredProcedureIds: [], offeredGroupIds: [] };
    }

    const targetCenterId = activeHealthCenterId || user.activeHealthCenterId || user.healthCenterId;
    if (!targetCenterId) {
      return { isUnlimited: false, targetCenterId: null, offeredProcedureIds: [], offeredGroupIds: [] };
    }

    const [procs, groups] = await Promise.all([
      this.db.query.healthCenterProcedures.findMany({
        where: and(
          eq(schema.healthCenterProcedures.healthCenterId, targetCenterId),
          eq(schema.healthCenterProcedures.isOffered, true),
        ),
        columns: { procedureId: true },
      }),
      this.db.query.healthCenterProcedureGroups.findMany({
        where: and(
          eq(schema.healthCenterProcedureGroups.healthCenterId, targetCenterId),
          eq(schema.healthCenterProcedureGroups.isOffered, true),
        ),
        columns: { procedureGroupId: true },
      }),
    ]);

    return {
      isUnlimited: false,
      targetCenterId,
      offeredProcedureIds: procs.map((p) => p.procedureId),
      offeredGroupIds: groups.map((g) => g.procedureGroupId),
    };
  }

  async assertRegulatorCanManageRequest(request: any, user: any, activeHealthCenterId?: string) {
    const scope = await this.checkRegulatorScope(user, activeHealthCenterId);
    if (scope.isUnlimited) return;

    if (!scope.targetCenterId) {
      throw new ForbiddenException(
        'Acesso negado: Usuário regulador não possui nenhuma unidade de saúde ativa vinculada.',
      );
    }

    const isExecuting = request.executingHealthCenterId && request.executingHealthCenterId === scope.targetCenterId;
    const isProcedureOffered = request.procedureId && scope.offeredProcedureIds.includes(request.procedureId);
    const isGroupOffered = request.procedureGroupId && scope.offeredGroupIds.includes(request.procedureGroupId);

    if (!isExecuting && !isProcedureOffered && !isGroupOffered) {
      throw new ForbiddenException(
        'Acesso negado: Este procedimento/exame não é ofertado pela sua unidade de saúde executante vinculada ativa.',
      );
    }
  }

  async getMyScope(user: any, requestedCenterId?: string) {
    const isAdmin =
      user?.profile?.name === 'Administrador' ||
      user?.profile?.profilePermissions?.some((pp: any) => pp.permission?.name === 'admin:access') ||
      user?.userProfiles?.some(
        (up: any) =>
          up.profile?.name === 'Administrador' ||
          up.profile?.profilePermissions?.some((pp: any) => pp.permission?.name === 'admin:access'),
      );

    const isMunicipalRegulator = Boolean(user?.isMunicipalRegulator);
    const activeCenterId = requestedCenterId || user?.activeHealthCenterId || user?.healthCenterId;

    let activeHealthCenter = null;
    let offeredProceduresCount = 0;
    let offeredProcedureGroupsCount = 0;

    if (activeCenterId) {
      const [hc, procs, groups] = await Promise.all([
        this.db.query.healthCenters.findFirst({
          where: eq(schema.healthCenters.id, activeCenterId),
          columns: { id: true, name: true, cnes: true },
        }),
        this.db.query.healthCenterProcedures.findMany({
          where: and(
            eq(schema.healthCenterProcedures.healthCenterId, activeCenterId),
            eq(schema.healthCenterProcedures.isOffered, true),
          ),
          columns: { procedureId: true },
        }),
        this.db.query.healthCenterProcedureGroups.findMany({
          where: and(
            eq(schema.healthCenterProcedureGroups.healthCenterId, activeCenterId),
            eq(schema.healthCenterProcedureGroups.isOffered, true),
          ),
          columns: { procedureGroupId: true },
        }),
      ]);
      activeHealthCenter = hc || null;
      offeredProceduresCount = procs.length;
      offeredProcedureGroupsCount = groups.length;
    }

    return {
      isMunicipalRegulator,
      isAdmin,
      activeHealthCenter,
      offeredProceduresCount,
      offeredProcedureGroupsCount,
    };
  }


  async findQuotas(query: any) {
    const conditions: any[] = [];
    if (query.executingHealthCenterId) {
      conditions.push(eq(schema.regulationQuotas.executingHealthCenterId, query.executingHealthCenterId));
    }
    if (query.targetDate) {
      conditions.push(eq(schema.regulationQuotas.targetDate, query.targetDate));
    }

    const items = await this.db.query.regulationQuotas.findMany({
      where: conditions.length > 0 ? and(...conditions) : undefined,
      with: {
        executingHealthCenter: { columns: { id: true, name: true, cnes: true } },
        specialty: { columns: { id: true, name: true } },
        procedure: { columns: { id: true, code: true, name: true } },
        doctor: { columns: { id: true, name: true } },
      },
      orderBy: [desc(schema.regulationQuotas.targetDate)],
    });

    return items;
  }

  async createQuota(data: any) {
    if (!data.executingHealthCenterId) throw new BadRequestException('Unidade executante é obrigatória');
    if (!data.type) throw new BadRequestException('Tipo é obrigatório');
    if (!data.targetDate) throw new BadRequestException('Data alvo é obrigatória');
    if (!data.startTime) throw new BadRequestException('Horário inicial é obrigatório');

    const [newQuota] = await this.db.insert(schema.regulationQuotas).values({
      id: crypto.randomUUID(),
      executingHealthCenterId: data.executingHealthCenterId,
      type: data.type,
      specialtyId: data.specialtyId || null,
      procedureId: data.procedureId || null,
      doctorId: data.doctorId || null,
      targetDate: data.targetDate,
      startTime: data.startTime,
      endTime: data.endTime || null,
      intervalMinutes: data.intervalMinutes || 20,
      totalSlots: data.totalSlots || 10,
      reservedSlots: 0,
      isActive: true,
      createdAt: new Date().toISOString(),
    }).returning();

    return newQuota;
  }

  // =========================================================================
  // CONSULTA DETALHADA
  // =========================================================================

}
