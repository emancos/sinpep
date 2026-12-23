import { Injectable, Inject } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, and, or, asc, gt } from 'drizzle-orm';
import * as schema from '../database';
import {
  isProcedureCompatibleWithSpecialty,
  isDoctorInCenter,
  isDoctorAllowedForProcedure,
} from './schedule-slots.util';

@Injectable()
export class ScheduleDependenciesService {
  constructor(
    @Inject('DATABASE_CONNECTION')
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async getDependencies(filters: {
    healthCenterId?: string;
    procedureId?: string;
    procedureGroupId?: string;
    doctorId?: string;
    cbo?: string;
    scheduleType?: string; // 'CONSULTA' | 'EXAME' | 'PROCEDIMENTO'
  }) {
    const scheduleType = filters.scheduleType || 'CONSULTA';

    // 1.1 Estabelecimentos Executantes
    const allCenters = await this.db.query.healthCenters.findMany({
      where: eq(schema.healthCenters.stExecutante, true),
      orderBy: [asc(schema.healthCenters.name)],
    });

    // 1.2 Grupos de Procedimentos com seus procedimentos
    const rawGroups = await this.db.query.procedureGroups.findMany({
      where: eq(schema.procedureGroups.isActive, true),
      with: {
        procedures: {
          where: eq(schema.procedures.isActive, true),
          orderBy: [asc(schema.procedures.name)],
        },
      },
      orderBy: [asc(schema.procedureGroups.name)],
    });

    // 1.3 Procedimentos
    const rawProcedures = await this.db.query.procedures.findMany({
      where: eq(schema.procedures.isActive, true),
      orderBy: [asc(schema.procedures.name)],
    });

    // 1.4 Profissionais (Médicos com usuários ativos e unidades vinculadas)
    const allDoctors = await this.db.query.doctors.findMany({
      where: eq(schema.doctors.isActive, true),
      with: {
        user: {
          with: {
            userHealthCenters: true,
          },
        },
        doctorSpecialties: {
          with: { specialty: true },
        },
        doctorProcedures: {
          with: { procedure: true },
        },
        doctorProcedureGroups: {
          with: { procedureGroup: true },
        },
      },
      orderBy: [asc(schema.doctors.crm)],
    });

    // 1.5 Especialidades com CBO
    const allSpecialties = await this.db.query.specialties.findMany({
      where: eq(schema.specialties.isActive, true),
      orderBy: [asc(schema.specialties.name)],
    });

    // 1.6 Consulta de Cotas Pactuadas/Configuradas para o Estabelecimento Executante
    const quotaProcedureIds = new Set<string>();
    const quotaGroupIds = new Set<string>();
    const procedureQuotaMap = new Map<string, number>();
    const groupQuotaMap = new Map<string, number>();

    if (filters.healthCenterId) {
      const [hcProcs, hcProcQuotas, hcGroups, hcGroupQuotas] = await Promise.all([
        this.db.query.healthCenterProcedures.findMany({
          where: and(
            eq(schema.healthCenterProcedures.healthCenterId, filters.healthCenterId),
            or(
              eq(schema.healthCenterProcedures.isOffered, true),
              gt(schema.healthCenterProcedures.monthlyQuantity, 0),
            ),
          ),
        }),
        this.db.query.procedureSolicitorQuotas.findMany({
          where: and(
            eq(schema.procedureSolicitorQuotas.executingHealthCenterId, filters.healthCenterId),
            gt(schema.procedureSolicitorQuotas.monthlyQuota, 0),
          ),
        }),
        this.db.query.healthCenterProcedureGroups.findMany({
          where: and(
            eq(schema.healthCenterProcedureGroups.healthCenterId, filters.healthCenterId),
            or(
              eq(schema.healthCenterProcedureGroups.isOffered, true),
              gt(schema.healthCenterProcedureGroups.monthlyQuantity, 0),
            ),
          ),
        }),
        this.db.query.procedureGroupSolicitorQuotas.findMany({
          where: and(
            eq(schema.procedureGroupSolicitorQuotas.executingHealthCenterId, filters.healthCenterId),
            gt(schema.procedureGroupSolicitorQuotas.monthlyQuota, 0),
          ),
        }),
      ]);

      hcProcs.forEach((p) => {
        quotaProcedureIds.add(p.procedureId);
        procedureQuotaMap.set(p.procedureId, (procedureQuotaMap.get(p.procedureId) || 0) + (p.monthlyQuantity || 0));
      });
      hcProcQuotas.forEach((q) => {
        quotaProcedureIds.add(q.procedureId);
        procedureQuotaMap.set(q.procedureId, (procedureQuotaMap.get(q.procedureId) || 0) + (q.monthlyQuota || 0));
      });

      hcGroups.forEach((g) => {
        quotaGroupIds.add(g.procedureGroupId);
        groupQuotaMap.set(g.procedureGroupId, (groupQuotaMap.get(g.procedureGroupId) || 0) + (g.monthlyQuantity || 0));
      });
      hcGroupQuotas.forEach((gq) => {
        quotaGroupIds.add(gq.procedureGroupId);
        groupQuotaMap.set(gq.procedureGroupId, (groupQuotaMap.get(gq.procedureGroupId) || 0) + (gq.monthlyQuota || 0));
      });
    }

    // 1.7 Classificação robusta por scheduleType (CONSULTA, EXAME, PROCEDIMENTO)
    const isConsultationProcedure = (p: (typeof rawProcedures)[0]) => {
      const code = (p.code || '').replace(/\D/g, '');
      if (code.startsWith('03') || code.startsWith('3')) return true;
      const norm = p.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
      return norm.includes('CONSULTA') || norm.includes('ATENDIMENTO');
    };

    const isConsultationGroup = (g: (typeof rawGroups)[0]) => {
      const code = (g.groupCode || '').replace(/\D/g, '');
      if (code.startsWith('03') || code.startsWith('3')) return true;
      const norm = g.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
      return norm.includes('CONSULTA') || norm.includes('ATENDIMENTO');
    };

    const examKeywords = [
      'EXAME', 'DIAGNOST', 'TOMOGRAF', 'ULTRASS', 'ULTRASON', 'RESSON', 'RAIO-X',
      'RADIOL', 'RADIOGRAF', 'MAMOGRAF', 'ENDOSCOP', 'COLONOSCOP', 'HOLTER', 'MAPA',
      'ECG', 'ELETROCARDIOG', 'EEG', 'ELETROENCEFAL', 'ECOCARDIOG', 'CITOPATOL',
      'HISTOPATOL', 'BIOPSIA', 'LABORATOR', 'HEMOGRAMA', 'AUDIOMETR', 'ESPIROMETR',
      'DENSITOMETR', 'CINTILOGRAF', 'TESTE',
    ];

    const isExamProcedure = (p: (typeof rawProcedures)[0]) => {
      const code = (p.code || '').replace(/\D/g, '');
      if (code.startsWith('02') || code.startsWith('2')) return true;
      const norm = p.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
      if (examKeywords.some((k) => norm.includes(k))) return true;
      if (quotaProcedureIds.has(p.id) && !norm.includes('CONSULTA')) return true;
      return false;
    };

    const isExamGroup = (g: (typeof rawGroups)[0]) => {
      const code = (g.groupCode || '').replace(/\D/g, '');
      if (code.startsWith('02') || code.startsWith('2')) return true;
      const norm = g.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
      if (examKeywords.some((k) => norm.includes(k))) return true;
      if (quotaGroupIds.has(g.id) && !norm.includes('CONSULTA')) return true;
      return false;
    };

    let allProcedures = rawProcedures;
    let allGroups = rawGroups;

    if (scheduleType === 'CONSULTA') {
      allProcedures = rawProcedures.filter(isConsultationProcedure);
      allGroups = rawGroups.filter(isConsultationGroup);
    } else if (scheduleType === 'EXAME') {
      allProcedures = rawProcedures.filter(isExamProcedure);
      allGroups = rawGroups.filter(isExamGroup);
    } else if (scheduleType === 'PROCEDIMENTO') {
      allProcedures = rawProcedures.filter((p) => !isExamProcedure(p) && !isConsultationProcedure(p));
      allGroups = rawGroups.filter((g) => !isExamGroup(g) && !isConsultationGroup(g));
    }

    // Listas base para refinamento reativo
    let filteredCenters = allCenters;
    let filteredDoctors = allDoctors;
    let filteredProcedures = allProcedures;
    let filteredGroups = allGroups;
    let filteredCbos = allSpecialties.filter((s) => !!s.cbo);

    // REGRA 1: Filtro por Estabelecimento Executante (healthCenterId)
    if (filters.healthCenterId) {
      filteredDoctors = filteredDoctors.filter((d) => isDoctorInCenter(d, filters.healthCenterId!));

      const unitCbos = new Set<string>();
      filteredDoctors.forEach((d) => {
        d.doctorSpecialties?.forEach((ds) => {
          if (ds.specialty?.cbo) {
            unitCbos.add(ds.specialty.cbo);
          }
        });
      });

      if (unitCbos.size > 0) {
        filteredCbos = filteredCbos.filter((s) => unitCbos.has(s.cbo!));
      }

      filteredProcedures = allProcedures.filter(
        (p) => quotaProcedureIds.has(p.id) || (p.procedureGroupId && quotaGroupIds.has(p.procedureGroupId)),
      );
      filteredGroups = allGroups.filter(
        (g) => quotaGroupIds.has(g.id) || (g.procedures || []).some((p) => quotaProcedureIds.has(p.id)),
      );
    }

    // REGRA 2: Filtro por Grupo de Procedimentos (procedureGroupId)
    if (filters.procedureGroupId) {
      filteredGroups = filteredGroups.filter((g) => g.id === filters.procedureGroupId);
      filteredProcedures = filteredProcedures.filter(
        (p) => p.procedureGroupId === filters.procedureGroupId,
      );
      filteredDoctors = filteredDoctors.filter((d) =>
        filteredProcedures.some((proc) => isDoctorAllowedForProcedure(d, proc, scheduleType)),
      );
    }

    // REGRA 3: Filtro por Profissional (doctorId)
    if (filters.doctorId) {
      const selectedDoc = allDoctors.find((d) => d.id === filters.doctorId);
      if (selectedDoc) {
        const docCenters = new Set<string>();
        if (selectedDoc.user?.healthCenterId) docCenters.add(selectedDoc.user.healthCenterId);
        selectedDoc.user?.userHealthCenters?.forEach((uhc: any) => {
          if (uhc.healthCenterId) docCenters.add(uhc.healthCenterId);
        });
        if (docCenters.size > 0 && !filters.healthCenterId) {
          filteredCenters = filteredCenters.filter((c) => docCenters.has(c.id));
        }

        const docCbos = new Set(
          selectedDoc.doctorSpecialties?.map((ds) => ds.specialty?.cbo).filter(Boolean) as string[],
        );
        if (docCbos.size > 0) {
          filteredCbos = filteredCbos.filter((s) => docCbos.has(s.cbo!));
        }

        filteredProcedures = filteredProcedures.filter((proc) =>
          isDoctorAllowedForProcedure(selectedDoc, proc, scheduleType),
        );

        filteredGroups = filteredGroups.filter((group) =>
          (group.procedures || []).some((proc) =>
            isDoctorAllowedForProcedure(selectedDoc, proc, scheduleType),
          ),
        );
      }
    }

    // REGRA 4: Filtro por CBO (cbo)
    if (filters.cbo) {
      const targetSpecialty = allSpecialties.find((s) => s.cbo === filters.cbo);

      filteredDoctors = filteredDoctors.filter((d) =>
        d.doctorSpecialties?.some((ds) => ds.specialty?.cbo === filters.cbo),
      );

      const centersWithDoctor = new Set(
        filteredDoctors
          .flatMap((d) => [
            d.user?.healthCenterId,
            ...(d.user?.userHealthCenters?.map((uhc: any) => uhc.healthCenterId) || []),
          ])
          .filter(Boolean),
      );
      if (centersWithDoctor.size > 0 && !filters.healthCenterId) {
        filteredCenters = filteredCenters.filter((c) => centersWithDoctor.has(c.id));
      }

      if (targetSpecialty && scheduleType === 'CONSULTA') {
        filteredProcedures = filteredProcedures.filter((proc) =>
          isProcedureCompatibleWithSpecialty(proc.name, targetSpecialty.name, targetSpecialty.cbo),
        );
      }
    }

    // REGRA 5: Filtro por Procedimento Individual (procedureId)
    if (filters.procedureId) {
      const selectedProc = allProcedures.find((p) => p.id === filters.procedureId);
      if (selectedProc) {
        const matchingSpecs = allSpecialties.filter((spec) =>
          isProcedureCompatibleWithSpecialty(selectedProc.name, spec.name, spec.cbo),
        );
        const matchingCbos = new Set(matchingSpecs.map((s) => s.cbo).filter(Boolean) as string[]);

        if (matchingCbos.size > 0) {
          filteredCbos = filteredCbos.filter((s) => matchingCbos.has(s.cbo!));
        }

        filteredDoctors = filteredDoctors.filter((d) =>
          isDoctorAllowedForProcedure(d, selectedProc, scheduleType),
        );

        const centersWithDoc = new Set(
          filteredDoctors
            .flatMap((d) => [
              d.user?.healthCenterId,
              ...(d.user?.userHealthCenters?.map((uhc: any) => uhc.healthCenterId) || []),
            ])
            .filter(Boolean),
        );
        if (centersWithDoc.size > 0 && !filters.healthCenterId) {
          filteredCenters = filteredCenters.filter((c) => centersWithDoc.has(c.id));
        }
      }
    }

    // Refinamento de CBOs para consultas
    if (scheduleType === 'CONSULTA' && (filters.healthCenterId || filters.doctorId)) {
      if (filteredProcedures.length === 0) {
        filteredCbos = [];
      } else {
        filteredCbos = filteredCbos.filter((spec) =>
          filteredProcedures.some((proc) =>
            isProcedureCompatibleWithSpecialty(proc.name, spec.name, spec.cbo),
          ),
        );
      }
    }

    // Ordenação inteligente: procedimentos com cotas configuradas aparecem no topo
    filteredProcedures.sort((a, b) => {
      const aHasQuota = quotaProcedureIds.has(a.id) || (a.procedureGroupId ? quotaGroupIds.has(a.procedureGroupId) : false);
      const bHasQuota = quotaProcedureIds.has(b.id) || (b.procedureGroupId ? quotaGroupIds.has(b.procedureGroupId) : false);
      if (aHasQuota && !bHasQuota) return -1;
      if (!aHasQuota && bHasQuota) return 1;
      return a.name.localeCompare(b.name);
    });

    filteredGroups.sort((a, b) => {
      const aHasQuota = quotaGroupIds.has(a.id) || (a.procedures || []).some((p) => quotaProcedureIds.has(p.id));
      const bHasQuota = quotaGroupIds.has(b.id) || (b.procedures || []).some((p) => quotaProcedureIds.has(p.id));
      if (aHasQuota && !bHasQuota) return -1;
      if (!aHasQuota && bHasQuota) return 1;
      return a.name.localeCompare(b.name);
    });

    return {
      healthCenters: filteredCenters.map((c) => ({
        id: c.id,
        name: c.name,
        cnes: c.cnes,
        label: `${c.cnes ? c.cnes + ' - ' : ''}${c.name}`,
      })),
      procedureGroups: filteredGroups.map((g) => {
        const quotaTotal = groupQuotaMap.get(g.id) || 0;
        const hasQuota = quotaGroupIds.has(g.id) || quotaTotal > 0 || (g.procedures || []).some((p) => quotaProcedureIds.has(p.id));
        const quotaTag = quotaTotal > 0 ? ` [Cota: ${quotaTotal}/mês]` : hasQuota ? ` [Cota Configurada]` : '';
        return {
          id: g.id,
          name: g.name,
          groupCode: g.groupCode,
          hasQuota,
          quotaTotal,
          label: `${g.groupCode ? `[${g.groupCode}] ` : ''}${g.name}${quotaTag}`,
          procedures: (g.procedures || []).map((p) => {
            const pQuota = procedureQuotaMap.get(p.id) || 0;
            const pHasQuota = quotaProcedureIds.has(p.id) || hasQuota || pQuota > 0;
            const pTag = pQuota > 0 ? ` [Cota: ${pQuota}/mês]` : pHasQuota ? ` [Cota Configurada]` : '';
            return {
              id: p.id,
              code: p.code,
              name: p.name,
              hasQuota: pHasQuota,
              quotaTotal: pQuota,
              label: `${p.code ? p.code + ' - ' : ''}${p.name}${pTag}`,
            };
          }),
        };
      }),
      procedures: filteredProcedures.map((p) => {
        const pQuota = procedureQuotaMap.get(p.id) || 0;
        const hasQuota = quotaProcedureIds.has(p.id) || (p.procedureGroupId ? quotaGroupIds.has(p.procedureGroupId) : false) || pQuota > 0;
        const pTag = pQuota > 0 ? ` [Cota: ${pQuota}/mês]` : hasQuota ? ` [Cota Configurada]` : '';
        return {
          id: p.id,
          code: p.code,
          name: p.name,
          procedureGroupId: p.procedureGroupId,
          hasQuota,
          quotaTotal: pQuota,
          label: `${p.code ? p.code + ' - ' : ''}${p.name}${pTag}`,
        };
      }),
      doctors: filteredDoctors.map((d) => ({
        id: d.id,
        name: d.user?.name || `Dr. CRM ${d.crm}`,
        crm: `${d.crm || ''}${d.crmState ? '/' + d.crmState : ''}`,
        label: `${d.user?.name || 'Profissional'}${d.crm ? ` (CRM: ${d.crm})` : ''}`,
      })),
      cbos: filteredCbos.map((s) => ({
        cbo: s.cbo!,
        specialtyId: s.id,
        name: s.name,
        label: `${s.cbo} - ${s.name}`,
      })),
    };
  }
}
