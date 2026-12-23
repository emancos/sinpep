import { Injectable, Inject, Optional, HttpException, HttpStatus, BadRequestException } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, inArray, and, ilike, or, asc } from 'drizzle-orm';
import * as schema from '../database/schema';
import axios from 'axios';
import * as crypto from 'crypto';
import { DoctorsService } from '../doctors/doctors.service';
import { HealthCentersService } from '../health-centers/health-centers.service';
import { getDefaultExecutingCnes } from '../common/constants/executing-unit.constants';
import { EventsGateway } from '../events/events.gateway';
import { ReceptionEsusSyncService } from './reception-esus-sync.service';

@Injectable()
export class ReceptionService {
  private readonly esusSyncService: ReceptionEsusSyncService;

  constructor(
    @Inject('DATABASE_CONNECTION') private readonly db: NodePgDatabase<typeof schema>,
    private readonly doctorsService: DoctorsService,
    private readonly healthCentersService: HealthCentersService,
    private readonly eventsGateway: EventsGateway,
    @Optional() esusSyncService?: ReceptionEsusSyncService,
  ) {
    this.esusSyncService = esusSyncService ?? new ReceptionEsusSyncService(db, doctorsService, healthCentersService);
  }

  async getEsusSchedule(date: string, cnes: string, includeMeta = false, clientEsusHits?: any[]): Promise<any> {
    let records: any[] = [];
    const defaultCnes = getDefaultExecutingCnes();
    const normalizedCnes = (cnes || defaultCnes).replace(/\D/g, '');
    const normalizeSpecKey = (name?: string | null) => (name || 'GERAL').trim().toUpperCase();

    let resolvedExecutingUnit: { name: string; cnes: string } | null = null;
    try {
      if (normalizedCnes) {
        const unit = await this.db.query.healthCenters?.findFirst({
          where: eq(schema.healthCenters.cnes, normalizedCnes),
        });
        if (unit) {
          resolvedExecutingUnit = { name: unit.name, cnes: unit.cnes || normalizedCnes };
        }
      }
    } catch {
      // Fallback silencioso caso o query builder não esteja mockado em testes
    }

    // 1. Utiliza os hits do e-SUS enviados pelo navegador (quando disponíveis) ou consulta via API remota
    if (Array.isArray(clientEsusHits)) {
      records = clientEsusHits
        .map((hit: any) => (hit && typeof hit === 'object' && hit._source ? hit._source : hit))
        .filter(Boolean)
        .map((src: any) => ({
          ...src,
          source: 'ESUS',
        }));

      for (const record of records) {
        if (record.nuCnsProfissionalSolicitante && record.nuCpfProfissionalSolicitante) {
          try {
            await this.doctorsService.updateDoctorCpfAndCredentialsByCns(
              record.nuCnsProfissionalSolicitante,
              record.nuCpfProfissionalSolicitante
            );
          } catch (syncErr) {
            console.error('[Auto-Doctor-Sync] Erro ao sincronizar CPF do médico solicitante:', syncErr);
          }
        }
        if (record.nuCnsProfissionalExecutante && record.nuCpfProfissionalExecutante) {
          try {
            await this.doctorsService.updateDoctorCpfAndCredentialsByCns(
              record.nuCnsProfissionalExecutante,
              record.nuCpfProfissionalExecutante
            );
          } catch (syncErr) {
            console.error('[Auto-Doctor-Sync] Erro ao sincronizar CPF do médico executante:', syncErr);
          }
        }
      }
    } else if (process.env.ESUS_API_SECRET?.trim()) {
      try {
        const esusUrl = (
          process.env.ESUS_API_URL ||
          'https://regulacao-api.saude.gov.br/regulacao-producao/_search'
        ).trim();
        const rawSecret = process.env.ESUS_API_SECRET.trim();
        const authorizationHeader = rawSecret.startsWith('Basic ') ? rawSecret : `Basic ${rawSecret}`;

        const response = await axios.post(
          esusUrl,
          {
            size: 500,
            sort: [
              {
                "hrMarcacao.keyword": {
                  "order": "asc"
                }
              }
            ],
            query: {
              bool: {
                must: [
                  {
                    term: {
                      "coCnesEstabelecimentoExecutante": normalizedCnes || defaultCnes
                    }
                  },
                  {
                    range: {
                      dtMarcacao: {
                        gte: date,
                        lte: date,
                        format: "yyyy-MM-dd"
                      }
                    }
                  }
                ]
              }
            }
          },
          {
            headers: {
              'Authorization': authorizationHeader,
              'Content-Type': 'application/json',
              'User-Agent': 'SINPeP-Regulacao/1.0',
            },
            timeout: 7000,
          }
        );

        const hits = response.data?.hits?.hits || [];
        records = hits.map((hit: any) => ({
          ...hit._source,
          source: 'ESUS',
        }));

        // Sincroniza / atualiza CPF e credenciais dos médicos do e-SUS
        for (const record of records) {
          if (record.nuCnsProfissionalSolicitante && record.nuCpfProfissionalSolicitante) {
            try {
              await this.doctorsService.updateDoctorCpfAndCredentialsByCns(
                record.nuCnsProfissionalSolicitante,
                record.nuCpfProfissionalSolicitante
              );
            } catch (syncErr) {
              console.error('[Auto-Doctor-Sync] Erro ao sincronizar CPF do médico solicitante:', syncErr);
            }
          }
          if (record.nuCnsProfissionalExecutante && record.nuCpfProfissionalExecutante) {
            try {
              await this.doctorsService.updateDoctorCpfAndCredentialsByCns(
                record.nuCnsProfissionalExecutante,
                record.nuCpfProfissionalExecutante
              );
            } catch (syncErr) {
              console.error('[Auto-Doctor-Sync] Erro ao sincronizar CPF do médico executante:', syncErr);
            }
          }
        }
      } catch (esusError: any) {
        console.warn('[Reception] Aviso na comunicação com a API remota do e-SUS:', esusError?.message || esusError);
      }
    }

    const existingProtocols = new Set(records.map((r) => r.coSolicitacao).filter(Boolean));
    const existingRegulationRequestIds = new Set<string>();

    // Metadados de escalas nativas do SINPeP por especialidade/procedimento normalizado
    const sinpepMetaBySpec: Record<
      string,
      {
        availableSlots: number;
        bookedSlots: number;
        totalSlots: number;
        schedulesMap: Map<
          string,
          {
            scheduleId: string;
            doctorName: string;
            startTime: string;
            endTime: string;
            scheduleType: string;
          }
        >;
      }
    > = {};

    const ensureSinpepMeta = (specKey: string) => {
      if (!sinpepMetaBySpec[specKey]) {
        sinpepMetaBySpec[specKey] = {
          availableSlots: 0,
          bookedSlots: 0,
          totalSlots: 0,
          schedulesMap: new Map(),
        };
      }
      return sinpepMetaBySpec[specKey];
    };

    // 2. Consulta escalas e vagas (agendadas e disponíveis) nativas do SINPeP na data e unidade executante
    try {
      const localSlots = await this.db.query.scheduleSlots.findMany({
        where: and(
          eq(schema.scheduleSlots.date, date),
          inArray(schema.scheduleSlots.status, ['AGENDADO', 'DISPONIVEL']),
        ),
        with: {
          patient: true,
          regulationRequest: {
            with: {
              requestingHealthCenter: true,
              procedure: true,
              procedureGroup: true,
            },
          },
          schedule: {
            with: {
              executingHealthCenter: true,
              procedure: true,
              procedureGroup: true,
              doctor: {
                with: { user: true },
              },
            },
          },
        },
        orderBy: [asc(schema.scheduleSlots.time)],
      });

      // Filtra apenas escalas ativas e pertencentes ao CNES da unidade executante
      const filteredSlots = localSlots.filter((s) => {
        if (!s.schedule || s.schedule.isActive === false) return false;
        if (!normalizedCnes) return true;
        const slotCnes = (s.schedule.executingHealthCenter?.cnes || '').replace(/\D/g, '');
        return !slotCnes || slotCnes === normalizedCnes;
      });

      for (const slot of filteredSlots) {
        const scheduleSpecRaw =
          slot.schedule?.procedure?.name ||
          slot.schedule?.procedureGroup?.name ||
          'CONSULTA GERAL';
        const scheduleSpecKey = normalizeSpecKey(scheduleSpecRaw);

        const doctorName = (slot.schedule as any)?.doctor?.user?.name || 'Profissional';
        const unitName = slot.schedule?.executingHealthCenter?.name || resolvedExecutingUnit?.name || 'Unidade Executante';
        const unitCnes = (slot.schedule?.executingHealthCenter?.cnes || normalizedCnes || defaultCnes).replace(/\D/g, '');

        if (!resolvedExecutingUnit && (unitName || unitCnes)) {
          resolvedExecutingUnit = { name: unitName, cnes: unitCnes };
        }

        const meta = ensureSinpepMeta(scheduleSpecKey);
        meta.totalSlots += 1;
        if (slot.status === 'DISPONIVEL') {
          meta.availableSlots += 1;
        } else if (slot.status === 'AGENDADO') {
          meta.bookedSlots += 1;
        }

        if (slot.schedule?.id && !meta.schedulesMap.has(slot.schedule.id)) {
          meta.schedulesMap.set(slot.schedule.id, {
            scheduleId: slot.schedule.id,
            doctorName,
            startTime: slot.schedule.startTime || '',
            endTime: slot.schedule.endTime || '',
            scheduleType: slot.schedule.scheduleType || 'CONSULTA',
          });
        }

        if (slot.status !== 'AGENDADO') {
          continue;
        }

        const protocolNumber = slot.regulationRequest?.protocolNumber || `SINPEP-${slot.id.slice(0, 8)}`;
        if (existingProtocols.has(protocolNumber)) {
          continue; // Evita duplicações caso já tenha vindo do e-SUS
        }
        existingProtocols.add(protocolNumber);
        if (slot.regulationRequestId) {
          existingRegulationRequestIds.add(slot.regulationRequestId);
        }

        const bookedSpecName =
          slot.regulationRequest?.procedure?.name ||
          scheduleSpecRaw;

        records.push({
          coSolicitacao: protocolNumber,
          hrMarcacao: slot.time || 'Sem horário',
          dtMarcacao: slot.date,
          noProcedimentoInterno: normalizeSpecKey(bookedSpecName),
          pacienteNome: slot.patient?.name || 'Paciente',
          pacienteNuCpf: slot.patient?.cpf || '',
          pacienteNuCns: slot.patient?.cns || '',
          pacienteNoMunicipioResidencia: 'São Bento',
          noEstabelecimentoExecutante: unitName,
          coCnesEstabelecimentoExecutante: unitCnes,
          noProfissionalExecutante: doctorName,
          nuCnsProfissionalExecutante: slot.schedule?.doctor?.cns || '',
          nuCpfProfissionalExecutante: slot.schedule?.doctor?.cpf || '',
          confirmationToken: slot.regulationRequest?.confirmationToken || null,
          regulationRequestId: slot.regulationRequestId || null,
          slotId: slot.id,
          slotType: slot.slotType,
          source: 'SINPEP',
          patientId: slot.patientId,
        });
      }
    } catch (localErr) {
      console.error('[Reception] Erro ao carregar escalas e agendamentos nativos do SINPeP:', localErr);
    }

    // 3. Consulta solicitações de regulação do SINPeP agendadas diretamente (sem slot vinculado)
    try {
      const scheduledRequests = await this.db.query.regulationRequests?.findMany({
        where: and(
          eq(schema.regulationRequests.scheduledDate, date),
          eq(schema.regulationRequests.status, 'AGENDADA'),
        ),
        with: {
          patient: true,
          executingHealthCenter: true,
          procedure: true,
          procedureGroup: true,
          specialty: true,
          attendingDoctor: true,
        },
        orderBy: [asc(schema.regulationRequests.scheduledTime)],
      });

      for (const req of scheduledRequests || []) {
        if (existingRegulationRequestIds.has(req.id)) continue;
        const protocolNumber = req.protocolNumber || `SINPEP-REQ-${req.id.slice(0, 8)}`;
        if (existingProtocols.has(protocolNumber)) continue;

        const reqCnes = (req.executingHealthCenter?.cnes || '').replace(/\D/g, '');
        if (normalizedCnes && reqCnes && reqCnes !== normalizedCnes) continue;

        existingProtocols.add(protocolNumber);
        existingRegulationRequestIds.add(req.id);

        const specName =
          req.procedure?.name ||
          req.procedureGroup?.name ||
          req.specialty?.name ||
          'CONSULTA GERAL';
        const specKey = normalizeSpecKey(specName);
        const unitName = req.executingHealthCenter?.name || resolvedExecutingUnit?.name || 'Unidade Executante';
        const unitCnes = reqCnes || normalizedCnes || defaultCnes;

        if (!resolvedExecutingUnit && (unitName || unitCnes)) {
          resolvedExecutingUnit = { name: unitName, cnes: unitCnes };
        }

        const meta = ensureSinpepMeta(specKey);
        meta.bookedSlots += 1;
        meta.totalSlots += 1;

        records.push({
          coSolicitacao: protocolNumber,
          hrMarcacao: req.scheduledTime || 'Sem horário',
          dtMarcacao: req.scheduledDate || date,
          noProcedimentoInterno: specKey,
          pacienteNome: req.patient?.name || 'Paciente',
          pacienteNuCpf: req.patient?.cpf || '',
          pacienteNuCns: req.patient?.cns || '',
          pacienteNoMunicipioResidencia: 'São Bento',
          noEstabelecimentoExecutante: unitName,
          coCnesEstabelecimentoExecutante: unitCnes,
          noProfissionalExecutante: req.attendingDoctor?.name || 'Profissional',
          nuCnsProfissionalExecutante: '',
          nuCpfProfissionalExecutante: '',
          confirmationToken: req.confirmationToken || null,
          regulationRequestId: req.id,
          slotId: null,
          source: 'SINPEP',
          patientId: req.patientId,
        });
      }
    } catch (reqErr) {
      console.error('[Reception] Erro ao carregar solicitações agendadas do SINPeP:', reqErr);
    }

    // Extract CPFs and CNSs (with normalized digits fallback to avoid false "Novo" matches)
    const normalizeDigits = (val?: string | null) => String(val || '').replace(/\D/g, '');
    const formatCpfDigits = (digits: string) =>
      digits.length === 11
        ? digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
        : digits;

    const cpfCandidates = new Set<string>();
    const cnsCandidates = new Set<string>();
    for (const r of records) {
      if (r.pacienteNuCpf) {
        const rawCpf = String(r.pacienteNuCpf).trim();
        const digits = normalizeDigits(rawCpf);
        if (rawCpf) cpfCandidates.add(rawCpf);
        if (digits) {
          cpfCandidates.add(digits);
          if (digits.length === 11) cpfCandidates.add(formatCpfDigits(digits));
        }
      }
      if (r.pacienteNuCns) {
        const rawCns = String(r.pacienteNuCns).trim();
        const digits = normalizeDigits(rawCns);
        if (rawCns) cnsCandidates.add(rawCns);
        if (digits) cnsCandidates.add(digits);
      }
    }

    const localPatientsByCpf: Record<string, string> = {};
    const localPatientsByCns: Record<string, string> = {};

    const matchConditions = [];
    if (cpfCandidates.size > 0) {
      matchConditions.push(inArray(schema.patients.cpf, Array.from(cpfCandidates)));
    }
    if (cnsCandidates.size > 0) {
      matchConditions.push(inArray(schema.patients.cns, Array.from(cnsCandidates)));
    }

    if (matchConditions.length > 0) {
      const patients = await this.db
        .select({
          id: schema.patients.id,
          cpf: schema.patients.cpf,
          cns: schema.patients.cns,
        })
        .from(schema.patients)
        .where(matchConditions.length === 1 ? matchConditions[0] : or(...matchConditions));

      for (const p of patients) {
        if (p.cpf) {
          localPatientsByCpf[p.cpf] = p.id;
          const cpfDigits = normalizeDigits(p.cpf);
          if (cpfDigits) localPatientsByCpf[cpfDigits] = p.id;
        }
        if (p.cns) {
          localPatientsByCns[p.cns] = p.id;
          const cnsDigits = normalizeDigits(p.cns);
          if (cnsDigits) localPatientsByCns[cnsDigits] = p.id;
        }
      }
    }

    // Check attendance queue and queue settings for today
    const setting = await this.db.select().from(schema.queueSettings).where(eq(schema.queueSettings.id, 'priority_rule'));
    const priorityRule = (setting[0]?.value as 'PRIORITY_FIRST' | 'INTERLEAVED') || 'PRIORITY_FIRST';

    const queueItems = await this.db.select().from(schema.attendanceQueue).where(eq(schema.attendanceQueue.date, date));

    // Mapear o horário marcado (hrMarcacao) de cada agendamento
    const timeByEsusId = new Map<string, string>();
    for (const record of records) {
      if (record.coSolicitacao) {
        timeByEsusId.set(record.coSolicitacao, record.hrMarcacao || 'Sem horário');
      }
    }

    // Agrupar itens da fila separadamente por Especialidade E Horário (ex: "CONSULTA EM UROLOGIA___11:00", "CONSULTA EM UROLOGIA___15:00")
    const queueBySpecAndTime: Record<string, typeof queueItems> = {};
    for (const q of queueItems) {
      const time = (q.esusSolicitacaoId && timeByEsusId.get(q.esusSolicitacaoId)) || 'Sem horário';
      const groupKey = `${normalizeSpecKey(q.specialtyName)}___${time}`;
      if (!queueBySpecAndTime[groupKey]) {
        queueBySpecAndTime[groupKey] = [];
      }
      queueBySpecAndTime[groupKey].push(q);
    }

    // Para cada grupo (especialidade + horário), calcular a ordem de 1 até N separadamente
    const orderMap = new Map<string, number>();
    for (const groupItems of Object.values(queueBySpecAndTime)) {
      const aguardando = groupItems.filter(i => i.status === 'AGUARDANDO');
      const others = groupItems.filter(i => i.status !== 'AGUARDANDO');

      const prioritarios = aguardando
        .filter(i => i.priority === 'PRIORITARIO')
        .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));

      const convencionais = aguardando
        .filter(i => i.priority !== 'PRIORITARIO')
        .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));

      let orderedAguardando: typeof queueItems = [];
      if (priorityRule === 'INTERLEAVED') {
        const maxLen = Math.max(prioritarios.length, convencionais.length);
        for (let i = 0; i < maxLen; i++) {
          if (i < prioritarios.length) orderedAguardando.push(prioritarios[i]);
          if (i < convencionais.length) orderedAguardando.push(convencionais[i]);
        }
      } else {
        orderedAguardando = [...prioritarios, ...convencionais];
      }

      const finalOrdered = [...orderedAguardando, ...others];
      finalOrdered.forEach((item, index) => {
        orderMap.set(item.id, index + 1);
      });
    }

    const groupedBySpecialty: Record<string, any[]> = {};

    for (const record of records) {
      const spec = normalizeSpecKey(record.noProcedimentoInterno);
      if (!groupedBySpecialty[spec]) {
        groupedBySpecialty[spec] = [];
      }

      const recCpfDigits = normalizeDigits(record.pacienteNuCpf);
      const recCnsDigits = normalizeDigits(record.pacienteNuCns);
      const patientId =
        record.patientId ||
        (record.pacienteNuCpf ? localPatientsByCpf[record.pacienteNuCpf] : null) ||
        (recCpfDigits ? localPatientsByCpf[recCpfDigits] : null) ||
        (record.pacienteNuCns ? localPatientsByCns[record.pacienteNuCns] : null) ||
        (recCnsDigits ? localPatientsByCns[recCnsDigits] : null) ||
        null;
      const qItem = queueItems.find(q => q.esusSolicitacaoId === record.coSolicitacao);
      const calculatedOrder = qItem ? orderMap.get(qItem.id) || qItem.queueOrder : null;

      groupedBySpecialty[spec].push({
        ...record,
        source: record.source || 'ESUS',
        isRegistered: !!patientId,
        patientId: patientId || null,
        isQueued: !!qItem,
        queueId: qItem ? qItem.id : null,
        queueStatus: qItem ? qItem.status : null,
        queueOrder: calculatedOrder,
        attendanceOrder: calculatedOrder,
        priority: qItem ? qItem.priority : null,
        priorityRule,
      });
    }

    if (!includeMeta) {
      return groupedBySpecialty;
    }

    const specialtyMeta: Record<
      string,
      {
        sources: Array<'ESUS' | 'SINPEP'>;
        esusCount: number;
        sinpepBookedCount: number;
        sinpepAvailableSlots: number;
        sinpepTotalSlots: number;
        sinpepSchedules: Array<{
          scheduleId: string;
          doctorName: string;
          startTime: string;
          endTime: string;
          scheduleType: string;
        }>;
      }
    > = {};

    for (const [specKey, list] of Object.entries(groupedBySpecialty)) {
      const esusCount = list.filter((item) => item.source !== 'SINPEP').length;
      const sinpepRecordsCount = list.filter((item) => item.source === 'SINPEP').length;
      const sinpepInfo = sinpepMetaBySpec[specKey];
      const sinpepAvailableSlots = sinpepInfo?.availableSlots || 0;
      const sinpepTotalSlots = sinpepInfo?.totalSlots || sinpepRecordsCount;
      const sinpepSchedules = sinpepInfo ? Array.from(sinpepInfo.schedulesMap.values()) : [];

      const sources: Array<'ESUS' | 'SINPEP'> = [];
      if (esusCount > 0) sources.push('ESUS');
      if (sinpepRecordsCount > 0 || sinpepTotalSlots > 0 || sinpepSchedules.length > 0) {
        sources.push('SINPEP');
      }

      specialtyMeta[specKey] = {
        sources,
        esusCount,
        sinpepBookedCount: sinpepRecordsCount,
        sinpepAvailableSlots,
        sinpepTotalSlots,
        sinpepSchedules,
      };
    }

    if (!resolvedExecutingUnit) {
      for (const list of Object.values(groupedBySpecialty)) {
        const itemWithUnit = list.find(
          (item: any) => item.noEstabelecimentoExecutante || item.coCnesEstabelecimentoExecutante,
        );
        if (itemWithUnit) {
          resolvedExecutingUnit = {
            name: itemWithUnit.noEstabelecimentoExecutante || '',
            cnes: itemWithUnit.coCnesEstabelecimentoExecutante || normalizedCnes,
          };
          break;
        }
      }
    }

    return {
      specialties: groupedBySpecialty,
      meta: {
        executingUnit: resolvedExecutingUnit,
        specialtyMeta,
      },
    };
  }

  async enqueuePatient(
    patientId: string,
    specialtyName: string,
    date: string,
    esusSolicitacaoId: string,
    esusData?: any,
    priority: string = 'CONVENCIONAL',
    actorUserId?: string,
    authorizationKey?: string,
  ) {
    const isSinpep = esusData?.source === 'SINPEP';
    let normalizedAuthKey: string | null = null;

    if (authorizationKey !== undefined) {
      const cleanKey = String(authorizationKey || '').trim().toUpperCase();

      if (isSinpep) {
        if (!cleanKey) {
          throw new BadRequestException(
            'A chave de confirmação SINPeP é obrigatória para adicionar o paciente à fila.',
          );
        }

        const expectedToken = String(esusData?.confirmationToken || '').trim().toUpperCase();
        if (expectedToken && cleanKey !== expectedToken) {
          throw new BadRequestException(
            'Chave de confirmação SINPeP não corresponde a este atendimento.',
          );
        }

        if (esusData?.regulationRequestId) {
          const [regReq] = await this.db
            .select()
            .from(schema.regulationRequests)
            .where(eq(schema.regulationRequests.id, esusData.regulationRequestId));

          if (regReq) {
            const dbToken = String(regReq.confirmationToken || '').trim().toUpperCase();
            if (dbToken && dbToken !== cleanKey) {
              throw new BadRequestException(
                'Chave de confirmação SINPeP não corresponde a este atendimento.',
              );
            }

            const validatedAt = new Date().toISOString();
            await this.db
              .update(schema.regulationRequests)
              .set({
                tokenValidatedAt: validatedAt,
                tokenValidatedByUserId: actorUserId || null,
                updatedAt: validatedAt,
              })
              .where(eq(schema.regulationRequests.id, regReq.id));

            this.eventsGateway.server?.emit('regulation_updated', {
              type: 'TOKEN_VALIDATED',
              requestId: regReq.id,
            });
          }
        }

        normalizedAuthKey = cleanKey;
      } else {
        if (!/^[A-Z0-9]{6}$/.test(cleanKey)) {
          throw new BadRequestException(
            'A chave de autorização do e-SUS Regulação deve conter exatamente 6 caracteres alfanuméricos maiúsculos (Ex: JKKKPN).',
          );
        }
        normalizedAuthKey = cleanKey;
      }
    }

    if (esusData && esusData.source !== 'SINPEP') {
      await this.autoRegisterDoctor(esusData);
      try {
        await this.ensureCompatibleScheduleFromEsus({
          patientId,
          specialtyName,
          date,
          esusData,
          actorUserId,
        });
      } catch (err) {
        console.error('[Reception] Falha ao criar escala compatível a partir do e-SUS:', err);
      }
    }

    const priorityVal = priority === 'PRIORITARIO' ? 'PRIORITARIO' : 'CONVENCIONAL';
    
    const existing = await this.db.select().from(schema.attendanceQueue).where(and(eq(schema.attendanceQueue.patientId, patientId), eq(schema.attendanceQueue.date, date), eq(schema.attendanceQueue.specialtyName, specialtyName)));
    
    if (existing.length > 0) {
      const needsUpdate =
        existing[0].priority !== priorityVal ||
        (normalizedAuthKey && existing[0].authorizationKey !== normalizedAuthKey);

      if (needsUpdate) {
        const [updated] = await this.db.update(schema.attendanceQueue)
          .set({
            priority: priorityVal,
            ...(normalizedAuthKey ? { authorizationKey: normalizedAuthKey } : {}),
            updatedAt: new Date().toISOString(),
          })
          .where(eq(schema.attendanceQueue.id, existing[0].id))
          .returning();

        this.eventsGateway.server?.emit('queue_updated', {
          type: 'PRIORITY_UPDATED',
          patientId,
          specialtyName,
          date,
          queueId: existing[0].id,
          priority: priorityVal,
        });

        return updated;
      }
      return existing[0];
    }

    const allInSpec = await this.db.select().from(schema.attendanceQueue).where(and(eq(schema.attendanceQueue.specialtyName, specialtyName), eq(schema.attendanceQueue.date, date)));
    const queueOrder = allInSpec.length + 1;

    const [newItem] = await this.db.insert(schema.attendanceQueue).values({
      id: crypto.randomUUID(),
      patientId,
      specialtyName,
      date,
      esusSolicitacaoId,
      authorizationKey: normalizedAuthKey,
      queueOrder,
      priority: priorityVal,
      updatedAt: new Date().toISOString()
    }).returning();

    // Emite evento em tempo real via WebSocket para todos os clientes conectados
    this.eventsGateway.server?.emit('queue_updated', {
      type: 'PATIENT_ENQUEUED',
      patientId,
      specialtyName,
      date,
      esusSolicitacaoId,
      priority: priorityVal,
      queueId: newItem.id,
    });

    return newItem;
  }


  async createPatientFromEsus(payload: any, actorUserId?: string) {
    const { esusData, healthCenterId, healthAgentId, phones } = payload;

    const rawCpf = esusData?.pacienteNuCpf ? String(esusData.pacienteNuCpf).trim() : null;
    const rawCns = esusData?.pacienteNuCns ? String(esusData.pacienteNuCns).trim() : null;
    const cpfDigits = rawCpf ? rawCpf.replace(/\D/g, '') : '';
    const cnsDigits = rawCns ? rawCns.replace(/\D/g, '') : '';
    const formattedCpf =
      cpfDigits.length === 11
        ? cpfDigits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
        : rawCpf;

    // 1. Verifica se o paciente já existe no banco por CNS ou CPF antes de inserir
    const lookupConditions = [];
    if (rawCns) {
      const cnsValues = Array.from(new Set([rawCns, cnsDigits].filter(Boolean)));
      lookupConditions.push(inArray(schema.patients.cns, cnsValues));
    }
    if (rawCpf) {
      const cpfValues = Array.from(new Set([rawCpf, cpfDigits, formattedCpf].filter(Boolean) as string[]));
      lookupConditions.push(inArray(schema.patients.cpf, cpfValues));
    }

    let existingPatient: any = null;
    if (lookupConditions.length > 0) {
      const found = await this.db
        .select()
        .from(schema.patients)
        .where(lookupConditions.length === 1 ? lookupConditions[0] : or(...lookupConditions))
        .limit(1);
      existingPatient = found[0] || null;
    }

    const now = new Date().toISOString();
    const builtAddress = esusData?.pacienteEndereco
      ? `${esusData.pacienteEndereco} - ${esusData.pacienteBairro} - CEP: ${esusData.pacienteCep}`
      : null;

    let patientId: string;
    let reusedExisting = false;

    if (existingPatient) {
      patientId = existingPatient.id;
      reusedExisting = true;

      // Complementa dados faltantes sem sobrescrever informações já preenchidas
      const updatePayload: Record<string, any> = {
        isActive: true,
        updatedAt: now,
      };
      if (!existingPatient.cpf && rawCpf) updatePayload.cpf = rawCpf;
      if (!existingPatient.cns && rawCns) updatePayload.cns = rawCns;
      if (!existingPatient.healthCenterId && healthCenterId) updatePayload.healthCenterId = healthCenterId;
      if (!existingPatient.healthAgentId && healthAgentId) updatePayload.healthAgentId = healthAgentId;
      if (!existingPatient.address && builtAddress) updatePayload.address = builtAddress;

      await this.db
        .update(schema.patients)
        .set(updatePayload)
        .where(eq(schema.patients.id, patientId));

      // Garante existência de anamnese base
      const existingAnamnesis = await this.db
        .select({ id: schema.patientAnamnesis.id })
        .from(schema.patientAnamnesis)
        .where(eq(schema.patientAnamnesis.patientId, patientId))
        .limit(1);

      if (existingAnamnesis.length === 0) {
        await this.db.insert(schema.patientAnamnesis).values({
          id: crypto.randomUUID(),
          patientId,
          updatedAt: now,
        });
      }
    } else {
      patientId = crypto.randomUUID();

      // Create Patient
      await this.db.insert(schema.patients).values({
        id: patientId,
        name: esusData.pacienteNome,
        cpf: rawCpf || null,
        cns: rawCns || null,
        birthDate: esusData.pacienteDtNascimento
          ? new Date(esusData.pacienteDtNascimento).toISOString()
          : now,
        gender: esusData.pacienteCoSexo === 'F' ? 'Feminino' : esusData.pacienteCoSexo === 'M' ? 'Masculino' : 'Outro',
        healthCenterId: healthCenterId,
        healthAgentId: healthAgentId || null,
        address: builtAddress,
        isActive: true,
        updatedAt: now,
      });

      // Create Base Anamnesis
      await this.db.insert(schema.patientAnamnesis).values({
        id: crypto.randomUUID(),
        patientId,
        updatedAt: now,
      });
    }

    // Add Phones (evita duplicação quando reutilizando paciente existente)
    if (phones && Array.isArray(phones)) {
      const existingPhones = reusedExisting
        ? await this.db
            .select({ phoneNumber: schema.patientPhones.phoneNumber })
            .from(schema.patientPhones)
            .where(eq(schema.patientPhones.patientId, patientId))
        : [];
      const existingPhoneSet = new Set(
        existingPhones.map((ep: any) => String(ep.phoneNumber || '').replace(/\D/g, '')),
      );

      for (const p of phones) {
        if (p.number) {
          const digits = String(p.number).replace(/\D/g, '');
          if (digits && existingPhoneSet.has(digits)) continue;
          await this.db.insert(schema.patientPhones).values({
            id: crypto.randomUUID(),
            patientId,
            phoneNumber: p.number,
            isWhatsapp: p.isWhatsapp || false,
            updatedAt: now,
          });
          if (digits) existingPhoneSet.add(digits);
        }
      }
    }

    // Auto enqueue and doctor register
    await this.enqueuePatient(
      patientId,
      esusData.noProcedimentoInterno || 'GERAL',
      esusData.dtMarcacao || new Date().toISOString().split('T')[0],
      esusData.coSolicitacao,
      esusData,
      payload.priority || 'CONVENCIONAL',
      actorUserId,
    );

    return { patientId, reusedExisting };
  }

  /**
   * Garante a criação (idempotente) de uma escala compatível em "Agendas & Escalas"
   * quando o recepcionista inicia uma nova fila de espera oriunda do e-SUS Regulação.
   */

  async ensureCompatibleScheduleFromEsus(
    params: Omit<Parameters<ReceptionEsusSyncService['ensureCompatibleScheduleFromEsus']>[0], 'getEsusScheduleFn'>,
  ) {
    return this.esusSyncService.ensureCompatibleScheduleFromEsus({
      ...params,
      getEsusScheduleFn: (date, cnes, includeMeta) => this.getEsusSchedule(date, cnes, includeMeta),
    });
  }

  async autoRegisterDoctor(esusData: any) {
    return this.esusSyncService.autoRegisterDoctor(esusData);
  }

  async getQueueSettings() {
    const setting = await this.db.select().from(schema.queueSettings).where(eq(schema.queueSettings.id, 'priority_rule'));
    return {
      rule: (setting[0]?.value as 'PRIORITY_FIRST' | 'INTERLEAVED') || 'PRIORITY_FIRST',
    };
  }

  async updateQueueSettings(rule: 'PRIORITY_FIRST' | 'INTERLEAVED') {
    const validRule = rule === 'INTERLEAVED' ? 'INTERLEAVED' : 'PRIORITY_FIRST';
    await this.db.insert(schema.queueSettings).values({
      id: 'priority_rule',
      value: validRule,
      updatedAt: new Date().toISOString(),
    }).onConflictDoUpdate({
      target: schema.queueSettings.id,
      set: {
        value: validRule,
        updatedAt: new Date().toISOString(),
      },
    });

    this.eventsGateway.server?.emit('queue_updated', {
      type: 'SETTINGS_UPDATED',
      rule: validRule,
    });

    return { rule: validRule };
  }

  async updateQueuePriority(queueId: string, priority: 'PRIORITARIO' | 'CONVENCIONAL') {
    const priorityVal = priority === 'PRIORITARIO' ? 'PRIORITARIO' : 'CONVENCIONAL';
    const [updated] = await this.db.update(schema.attendanceQueue)
      .set({ priority: priorityVal, updatedAt: new Date().toISOString() })
      .where(eq(schema.attendanceQueue.id, queueId))
      .returning();

    this.eventsGateway.server?.emit('queue_updated', {
      type: 'PRIORITY_UPDATED',
      queueId,
      priority: priorityVal,
    });

    return updated;
  }

  async updateQueueStatus(queueId: string, status: 'AGUARDANDO' | 'ATENDIDO' | 'CANCELADO') {
    const [updated] = await this.db.update(schema.attendanceQueue)
      .set({ status, updatedAt: new Date().toISOString() })
      .where(eq(schema.attendanceQueue.id, queueId))
      .returning();

    this.eventsGateway.server?.emit('queue_updated', {
      type: 'STATUS_UPDATED',
      queueId,
      status,
    });

    return updated;
  }
}

