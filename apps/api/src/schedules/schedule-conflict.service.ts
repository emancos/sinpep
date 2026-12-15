import { Injectable, Inject, BadRequestException } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, and, or, not } from 'drizzle-orm';
import * as schema from '../database';
import axios from 'axios';
import { DAY_MAP, timeToMinutes } from './schedule-slots.util';

@Injectable()
export class ScheduleConflictService {
  constructor(
    @Inject('DATABASE_CONNECTION')
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  /**
   * 2. Checagem Completa de Conflitos e Alertas de Agenda (SINPeP e e-SUS Regulação)
   */
  async checkConflicts(params: {
    doctorId: string;
    startDate: string;
    endDate: string;
    startTime: string;
    endTime: string;
    daysOfWeek: string[];
    excludeScheduleId?: string;
    esusHits?: any[];
  }) {
    const { doctorId, startDate, endDate, startTime, endTime, daysOfWeek, excludeScheduleId, esusHits } = params;

    const conflicts: Array<{
      source: 'SINPEP' | 'ESUS';
      severity: 'BLOCKING' | 'WARNING';
      title: string;
      message: string;
      details?: any;
    }> = [];

    const newStartMins = timeToMinutes(startTime);
    const newEndMins = timeToMinutes(endTime);

    // 2.1 Busca médico e dados cadastrais
    const doctor = await this.db.query.doctors.findFirst({
      where: eq(schema.doctors.id, doctorId),
      with: { user: true },
    });

    // 2.2 Conflito de Escala no SINPeP (Bloqueante)
    const doctorSchedules = await this.db.query.schedules.findMany({
      where: and(
        eq(schema.schedules.doctorId, doctorId),
        eq(schema.schedules.isActive, true),
        excludeScheduleId ? not(eq(schema.schedules.id, excludeScheduleId)) : undefined,
      ),
      with: {
        procedure: true,
        procedureGroup: true,
        executingHealthCenter: true,
      },
    });

    for (const existing of doctorSchedules) {
      const datesOverlap = startDate <= existing.endDate && endDate >= existing.startDate;
      if (!datesOverlap) continue;

      const commonDays = daysOfWeek.filter((d) => existing.daysOfWeek.includes(d));
      if (commonDays.length === 0) continue;

      const existStartMins = timeToMinutes(existing.startTime);
      const existEndMins = timeToMinutes(existing.endTime);

      const timesOverlap = newStartMins < existEndMins && newEndMins > existStartMins;
      if (timesOverlap) {
        conflicts.push({
          source: 'SINPEP',
          severity: 'BLOCKING',
          title: 'Conflito de Escala no SINPeP',
          message: `O profissional já possui a escala "${existing.procedure?.name || existing.procedureGroup?.name || 'Atendimento'}" na unidade "${existing.executingHealthCenter?.name || 'Unidade'}" das ${existing.startTime} às ${existing.endTime} nos dias [${commonDays.join(', ')}].`,
          details: {
            scheduleId: existing.id,
            procedure: existing.procedure?.name || existing.procedureGroup?.name,
            healthCenter: existing.executingHealthCenter?.name,
            startTime: existing.startTime,
            endTime: existing.endTime,
            days: commonDays,
          },
        });
      }
    }

    // 2.3 Checagem de Conflitos / Agendamentos no e-SUS Regulação (Alerta Informativo)
    const esusMatches: any[] = [];
    let resolvedEsusHits: any[] = [];

    if (Array.isArray(esusHits)) {
      resolvedEsusHits = esusHits;
    } else if (process.env.ESUS_API_SECRET?.trim() && (doctor?.cns || doctor?.cpf || doctor?.user?.name)) {
      try {
        const esusUrl = (
          process.env.ESUS_API_URL ||
          'https://regulacao-api.saude.gov.br/regulacao-producao/_search'
        ).trim();
        const rawSecret = process.env.ESUS_API_SECRET.trim();
        const authorizationHeader = rawSecret.startsWith('Basic ') ? rawSecret : `Basic ${rawSecret}`;

        const queryTerms: any[] = [];
        if (doctor.cns) queryTerms.push({ term: { "nuCnsProfissionalExecutante": doctor.cns } });
        if (doctor.cpf) queryTerms.push({ term: { "nuCpfProfissionalExecutante": doctor.cpf } });
        if (doctor.user?.name) {
          queryTerms.push({ match_phrase: { "noProfissionalExecutante": doctor.user.name } });
        }

        const esusRes = await axios.post(
          esusUrl,
          {
            size: 200,
            query: {
              bool: {
                must: [
                  { bool: { should: queryTerms, minimum_should_match: 1 } },
                  { range: { dtMarcacao: { gte: startDate, lte: endDate, format: "yyyy-MM-dd" } } },
                ],
              },
            },
          },
          {
            headers: {
              'Authorization': authorizationHeader,
              'Content-Type': 'application/json',
              'User-Agent': 'SINPeP-Regulacao/1.0',
            },
            timeout: 3000,
          },
        );

        resolvedEsusHits = esusRes.data?.hits?.hits || [];
      } catch (err: any) {
        // Falhas na consulta remota do e-SUS não bloqueiam o fluxo
      }
    }

    for (const hit of resolvedEsusHits) {
      const src = hit && typeof hit === 'object' && hit._source ? hit._source : hit;
      if (!src) continue;
      const dtStr = src.dtMarcacao;
      const hrStr = src.hrMarcacao || '07:00';
      if (dtStr) {
        const dt = new Date(`${dtStr}T00:00:00`);
        const dayName = DAY_MAP[dt.getDay()];
        if (daysOfWeek.length === 0 || daysOfWeek.includes(dayName)) {
          const slotMins = timeToMinutes(hrStr);
          if (slotMins >= newStartMins && slotMins < newEndMins) {
            esusMatches.push({
              date: dtStr,
              time: hrStr,
              procedure: src.noProcedimentoInterno || 'CONSULTA',
              patient: src.pacienteNome,
              healthCenter: src.noEstabelecimentoExecutante,
            });
          }
        }
      }
    }

    if (esusMatches.length > 0) {
      const distinctDates = Array.from(new Set(esusMatches.map((m) => m.date))).slice(0, 5);
      const distinctProcs = Array.from(new Set(esusMatches.map((m) => m.procedure))).slice(0, 3);
      const distinctUnits = Array.from(new Set(esusMatches.map((m) => m.healthCenter).filter(Boolean))).slice(0, 2);

      conflicts.push({
        source: 'ESUS',
        severity: 'WARNING',
        title: 'Agendamentos Detectados no e-SUS Regulação',
        message: `Atenção: Foram identificados ${esusMatches.length} agendamento(s) para o médico no e-SUS Regulação no período selecionado nos mesmos dias/horários (${distinctProcs.join(', ')}). Verifique os limites de horário e capacidade do profissional para evitar sobrecarga assistencial.`,
        details: {
          totalAppointments: esusMatches.length,
          sampleDates: distinctDates,
          procedures: distinctProcs,
          units: distinctUnits,
        },
      });
    }

    const hasBlockingConflict = conflicts.some((c) => c.severity === 'BLOCKING');
    const hasWarning = conflicts.some((c) => c.severity === 'WARNING');

    return {
      hasBlockingConflict,
      hasWarning,
      conflicts,
    };
  }

  /**
   * 2.1 Validação Anti-Conflito de Horário do Profissional (Bloqueio ao Salvar)
   */
  async validateAntiConflict(
    doctorId: string,
    startDate: string,
    endDate: string,
    startTime: string,
    endTime: string,
    daysOfWeek: string[],
    excludeScheduleId?: string,
  ) {
    const check = await this.checkConflicts({
      doctorId,
      startDate,
      endDate,
      startTime,
      endTime,
      daysOfWeek,
      excludeScheduleId,
    });

    const blocking = check.conflicts.find((c) => c.severity === 'BLOCKING');
    if (blocking) {
      throw new BadRequestException(blocking.message);
    }
  }
}
