import { Injectable, Inject } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, inArray, and, ilike, or, asc } from 'drizzle-orm';
import * as schema from '../database/schema';
import * as crypto from 'crypto';
import { DoctorsService } from '../doctors/doctors.service';
import { HealthCentersService } from '../health-centers/health-centers.service';

@Injectable()
export class ReceptionEsusSyncService {
  constructor(
    @Inject('DATABASE_CONNECTION') private readonly db: NodePgDatabase<typeof schema>,
    private readonly doctorsService: DoctorsService,
    private readonly healthCentersService: HealthCentersService,
  ) {}

  async ensureCompatibleScheduleFromEsus(params: {
    getEsusScheduleFn?: (date: string, cnes: string, includeMeta?: boolean) => Promise<any>;
    patientId: string;
    specialtyName: string;
    date: string;
    esusData: any;
    actorUserId?: string;
  }): Promise<{ scheduleId: string; created: boolean; slotsCount: number } | null> {
    const { patientId, specialtyName, date, esusData, actorUserId } = params;
    if (!esusData || esusData.source === 'SINPEP' || !date) {
      return null;
    }

    // 1. Resolve Unidade Executante pelo CNES ou nome
    const rawCnes = String(esusData.coCnesEstabelecimentoExecutante || '').replace(/\D/g, '');
    let healthCenter: any = null;
    if (rawCnes) {
      const hcs = await this.db
        .select()
        .from(schema.healthCenters)
        .where(eq(schema.healthCenters.cnes, rawCnes))
        .limit(1);
      healthCenter = hcs[0] || null;
    }
    if (!healthCenter && esusData.noEstabelecimentoExecutante) {
      const hcs = await this.db
        .select()
        .from(schema.healthCenters)
        .where(ilike(schema.healthCenters.name, `%${String(esusData.noEstabelecimentoExecutante).trim()}%`))
        .limit(1);
      healthCenter = hcs[0] || null;
    }
    if (!healthCenter) return null;

    // 2. Resolve Profissional (Médico) pelo CPF ou CNS
    const rawDocCpf = String(esusData.nuCpfProfissionalExecutante || '').trim();
    const docCpfDigits = rawDocCpf.replace(/\D/g, '');
    const formattedDocCpf =
      docCpfDigits.length === 11
        ? docCpfDigits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
        : rawDocCpf;
    const rawDocCns = String(esusData.nuCnsProfissionalExecutante || '').trim();

    const docConditions = [];
    if (rawDocCpf) docConditions.push(eq(schema.doctors.cpf, rawDocCpf));
    if (docCpfDigits && docCpfDigits !== rawDocCpf) docConditions.push(eq(schema.doctors.cpf, docCpfDigits));
    if (formattedDocCpf && formattedDocCpf !== rawDocCpf) docConditions.push(eq(schema.doctors.cpf, formattedDocCpf));
    if (rawDocCns) docConditions.push(eq(schema.doctors.cns, rawDocCns));

    if (docConditions.length === 0) return null;

    const doctor = await this.db.query.doctors.findFirst({
      where: docConditions.length === 1 ? docConditions[0] : or(...docConditions),
      with: {
        doctorSpecialties: {
          with: { specialty: true },
        },
      },
    });
    if (!doctor) return null;

    // 3. Resolve Procedimento compatível e classifica tipo da escala
    const procSearch = String(esusData.noProcedimentoInterno || specialtyName || '').trim();
    let procedure: any = null;
    if (procSearch) {
      const procs = await this.db
        .select()
        .from(schema.procedures)
        .where(ilike(schema.procedures.name, `%${procSearch}%`))
        .limit(1);
      procedure = procs[0] || null;
    }

    const normProc = procSearch
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();
    const procCode = String(procedure?.code || '').replace(/\D/g, '');

    let scheduleType: 'CONSULTA' | 'EXAME' | 'PROCEDIMENTO' = 'CONSULTA';
    if (
      procCode.startsWith('02') ||
      ['EXAME', 'ULTRASS', 'TOMOGRAF', 'RAIO', 'ECG', 'ECOCARDIO', 'ENDOSCOP', 'MAMOGRAF'].some((k) =>
        normProc.includes(k),
      )
    ) {
      scheduleType = 'EXAME';
    } else if (
      procCode &&
      !procCode.startsWith('03') &&
      !normProc.includes('CONSULTA') &&
      !normProc.includes('ATENDIMENTO')
    ) {
      scheduleType = 'PROCEDIMENTO';
    }

    // 4. Resolve CBO do profissional (ou fallback compatível)
    const cbo =
      (doctor as any).doctorSpecialties?.find((ds: any) => ds.specialty?.cbo)?.specialty?.cbo ||
      '225125';

    // 5. Dia da semana e janela de horário
    const dayMap: Record<number, string> = {
      0: 'DOMINGO',
      1: 'SEGUNDA',
      2: 'TERCA',
      3: 'QUARTA',
      4: 'QUINTA',
      5: 'SEXTA',
      6: 'SABADO',
    };
    const [y, m, d] = date.split('-').map(Number);
    const dayOfWeek = dayMap[new Date(Date.UTC(y, m - 1, d)).getUTCDay()] || 'SEGUNDA';

    const parseValidTime = (val?: string | null): string | null => {
      const mTime = String(val || '').trim().match(/^(\d{2}):(\d{2})$/);
      return mTime ? `${mTime[1]}:${mTime[2]}` : null;
    };

    const currentStartTime = parseValidTime(esusData.hrMarcacao) || '07:00';

    // 6. Idempotência: verifica se já existe escala compatível para esta unidade, médico, data e procedimento
    const existingSchedules = await this.db.query.schedules.findMany({
      where: and(
        eq(schema.schedules.executingHealthCenterId, healthCenter.id),
        eq(schema.schedules.doctorId, doctor.id),
        eq(schema.schedules.startDate, date),
        eq(schema.schedules.endDate, date),
      ),
    });

    const compatibleExisting = existingSchedules.find((s: any) => {
      if (procedure?.id && s.procedureId === procedure.id) return true;
      if (!procedure?.id && s.cbo === cbo && s.scheduleType === scheduleType) return true;
      return false;
    });

    const now = new Date().toISOString();
    let scheduleId: string;
    let created = false;
    let totalCreatedSlots = 0;

    if (compatibleExisting) {
      scheduleId = compatibleExisting.id;

      // Verifica se já existe slot vinculado a este paciente
      const existingPatientSlot = await this.db.query.scheduleSlots.findFirst({
        where: and(
          eq(schema.scheduleSlots.scheduleId, scheduleId),
          eq(schema.scheduleSlots.date, date),
          eq(schema.scheduleSlots.patientId, patientId),
        ),
      });

      if (!existingPatientSlot) {
        // Se houver um slot pré-criado na carga inicial do lote ainda sem patientId (paciente era "Novo"), vincula-o
        const allScheduleSlots = await this.db.query.scheduleSlots.findMany({
          where: and(
            eq(schema.scheduleSlots.scheduleId, scheduleId),
            eq(schema.scheduleSlots.date, date),
          ),
        });
        const unlinkedSlot =
          allScheduleSlots.find((s: any) => !s.patientId && s.time === currentStartTime) ||
          allScheduleSlots.find((s: any) => !s.patientId);

        if (unlinkedSlot) {
          await this.db
            .update(schema.scheduleSlots)
            .set({
              patientId,
              status: 'AGENDADO',
              bookedByUserId: actorUserId || doctor.userId,
              bookedAt: now,
              updatedAt: now,
            })
            .where(eq(schema.scheduleSlots.id, unlinkedSlot.id));
        } else {
          await this.db.insert(schema.scheduleSlots).values({
            id: crypto.randomUUID(),
            scheduleId,
            date,
            time: currentStartTime,
            slotType: 'PRIMEIRA_VEZ',
            status: 'AGENDADO',
            patientId,
            bookedByUserId: actorUserId || doctor.userId,
            bookedAt: now,
            createdAt: now,
            updatedAt: now,
          });
          totalCreatedSlots = 1;

          await this.db
            .update(schema.schedules)
            .set({
              firstTimeQuantity: (compatibleExisting.firstTimeQuantity || 0) + 1,
              updatedAt: now,
            })
            .where(eq(schema.schedules.id, scheduleId));
        }
      }
    } else {
      // Primeiro paciente da fila: carrega TODOS os agendamentos do e-SUS desta especialidade/médico na data
      const normalizedSpecKey = (esusData.noProcedimentoInterno || specialtyName || 'GERAL')
        .trim()
        .toUpperCase();

      let batchAppointments: Array<{
        patientId: string | null;
        time: string;
        coSolicitacao?: string;
      }> = [];

      try {
        const groupedDaySchedule = params.getEsusScheduleFn ? await params.getEsusScheduleFn(date, rawCnes || healthCenter.cnes, false) : null;
        const specAppointments: any[] = groupedDaySchedule?.[normalizedSpecKey] || [];
        const esusMatches = specAppointments.filter((item: any) => {
          if (item.source === 'SINPEP') return false;
          const itemDocCpf = String(item.nuCpfProfissionalExecutante || '').replace(/\D/g, '');
          const itemDocCns = String(item.nuCnsProfissionalExecutante || '').trim();
          if (docCpfDigits && itemDocCpf && itemDocCpf !== docCpfDigits) return false;
          if (rawDocCns && itemDocCns && itemDocCns !== rawDocCns) return false;
          return true;
        });

        batchAppointments = esusMatches.map((item: any) => {
          const isCurrent =
            (esusData.coSolicitacao && item.coSolicitacao === esusData.coSolicitacao) ||
            (item.patientId && item.patientId === patientId);
          return {
            patientId: isCurrent ? patientId : (item.patientId || null),
            time: parseValidTime(item.hrMarcacao) || currentStartTime,
            coSolicitacao: item.coSolicitacao,
          };
        });
      } catch (batchErr) {
        console.warn('[Reception] Fallback para agendamento individual ao criar escala e-SUS:', batchErr);
      }

      // Garante que o paciente atual esteja sempre incluído no lote
      const hasCurrentInBatch = batchAppointments.some(
        (b) =>
          (b.patientId && b.patientId === patientId) ||
          (esusData.coSolicitacao && b.coSolicitacao === esusData.coSolicitacao),
      );
      if (!hasCurrentInBatch) {
        batchAppointments.push({
          patientId,
          time: currentStartTime,
          coSolicitacao: esusData.coSolicitacao,
        });
      }

      batchAppointments.sort((a, b) => a.time.localeCompare(b.time));

      const startTime = batchAppointments[0]?.time || currentStartTime;
      const lastTime = batchAppointments[batchAppointments.length - 1]?.time || startTime;
      const startHour = parseInt(startTime.split(':')[0], 10);
      const lastHour = parseInt(lastTime.split(':')[0], 10);
      const startMin = startTime.split(':')[1];
      const endHour = Math.min(22, Math.max(startHour + 4, lastHour + 1));
      const endTime = `${String(endHour).padStart(2, '0')}:${startMin}`;

      scheduleId = crypto.randomUUID();
      created = true;

      await this.db.insert(schema.schedules).values({
        id: scheduleId,
        executingHealthCenterId: healthCenter.id,
        scheduleType,
        procedureId: procedure?.id || null,
        procedureGroupId: procedure?.procedureGroupId || null,
        doctorId: doctor.id,
        cbo,
        enabledProcedureIds: procedure?.id ? [procedure.id] : [],
        startDate: date,
        endDate: date,
        startTime,
        endTime,
        daysOfWeek: [dayOfWeek],
        firstTimeQuantity: batchAppointments.length,
        firstTimeMinutes: 20,
        returnQuantity: 0,
        returnMinutes: 0,
        regulatorReservedQuantity: 0,
        regulatorReservedMinutes: 0,
        autoSlotSplit: true,
        isLocalSchedule: true,
        isActive: true,
        notes: `Escala criada automaticamente a partir da fila de espera do e-SUS Regulação (${procSearch || 'Atendimento'}) com ${batchAppointments.length} agendamento(s).`,
        blockedDates: [],
        createdByUserId: actorUserId || doctor.userId,
        createdAt: now,
        updatedAt: now,
      });

      const slotsToInsert = batchAppointments.map((appt) => ({
        id: crypto.randomUUID(),
        scheduleId,
        date,
        time: appt.time,
        slotType: 'PRIMEIRA_VEZ' as const,
        status: 'AGENDADO' as const,
        patientId: appt.patientId,
        bookedByUserId: actorUserId || doctor.userId,
        bookedAt: now,
        createdAt: now,
        updatedAt: now,
      }));

      if (slotsToInsert.length > 0) {
        await this.db.insert(schema.scheduleSlots).values(slotsToInsert);
        totalCreatedSlots = slotsToInsert.length;
      }
    }

    return { scheduleId, created, slotsCount: totalCreatedSlots };
  }

  async autoRegisterDoctor(esusData: any) {
    if (!esusData) return;

    // Sincroniza CPF e credenciais caso o médico já esteja cadastrado com CPF mascarado (XXX.DDD.DDD.XX)
    if (esusData.nuCnsProfissionalSolicitante && esusData.nuCpfProfissionalSolicitante) {
      try {
        await this.doctorsService.updateDoctorCpfAndCredentialsByCns(
          esusData.nuCnsProfissionalSolicitante,
          esusData.nuCpfProfissionalSolicitante
        );
      } catch (e) {}
    }
    if (esusData.nuCnsProfissionalExecutante && esusData.nuCpfProfissionalExecutante) {
      try {
        await this.doctorsService.updateDoctorCpfAndCredentialsByCns(
          esusData.nuCnsProfissionalExecutante,
          esusData.nuCpfProfissionalExecutante
        );
      } catch (e) {}
    }

    if (!esusData.nuCpfProfissionalExecutante) return;
    console.log("[Auto-Doctor] Iniciando para CPF:", esusData.nuCpfProfissionalExecutante);
    const docCpf = esusData.nuCpfProfissionalExecutante;
    const docCnes = esusData.coCnesEstabelecimentoExecutante;
    const formattedDocCpf = docCpf.includes('.') ? docCpf : docCpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
    
    const existingConditions = [
      eq(schema.doctors.cpf, docCpf),
      eq(schema.doctors.cpf, formattedDocCpf),
    ];
    if (esusData.nuCnsProfissionalExecutante) {
      existingConditions.push(eq(schema.doctors.cns, esusData.nuCnsProfissionalExecutante));
    }

    const existingDocs = await this.db.select().from(schema.doctors).where(or(...existingConditions));
    console.log("[Auto-Doctor] Médicos existentes com esse CPF ou CNS:", existingDocs.length);
    
    if (existingDocs.length === 0) {
        try {
          console.log("[Auto-Doctor] Buscando no CNES para CNES:", docCnes, "Nome:", esusData.noProfissionalExecutante);
          const cnesData = await this.healthCentersService.searchProfessionals({ 
             nome: esusData.noProfissionalExecutante, 
             cnes: docCnes,
             profissao: 'MEDICO'
          });
          
          const profs = Array.isArray(cnesData) ? cnesData : cnesData?.data;
          const prof = profs && Array.isArray(profs) && profs.length > 0 ? profs[0] : null;
          console.log("[Auto-Doctor] Profissional retornado do CNES:", !!prof);
          
          let specialtyId = null;
          if (prof && prof.unidades) {
             const unitCbos = prof.unidades
                .filter((u: any) => u.codigo === docCnes && u.cbo)
                .map((u: any) => u.cbo);
                
             for (const cbo of unitCbos) {
                console.log("[Auto-Doctor] Buscando especialidade para CBO:", cbo.codigo, "ou Desc:", cbo.nome);
                const specs = await this.db.select().from(schema.specialties).where(or(eq(schema.specialties.cbo, cbo.codigo), ilike(schema.specialties.name, `%${cbo.nome}%`)));
                console.log("[Auto-Doctor] Especialidades encontradas no DB:", specs.length);
                if (specs.length > 0) {
                   specialtyId = specs[0].id;
                   break;
                }
             }
          }

          if (!specialtyId && esusData.noProcedimentoInterno) {
            const rawProc = (esusData.noProcedimentoInterno || '')
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .toUpperCase();

            let targetCbo: string | null = null;
            if (rawProc.includes('CARDIOLOG')) targetCbo = '225120';
            else if (rawProc.includes('ORTOPED') || rawProc.includes('TRAUMATO')) targetCbo = '225270';
            else if (rawProc.includes('PEDIAT') || rawProc.includes('INFANTIL')) targetCbo = '225124';
            else if (rawProc.includes('PSIQUIAT') || rawProc.includes('MENTAL')) targetCbo = '225133';
            else if (rawProc.includes('DERMATO')) targetCbo = '225135';
            else if (rawProc.includes('GINECO') || rawProc.includes('OBSTETR')) targetCbo = '225250';
            else if (rawProc.includes('UROLOG')) targetCbo = '225285';
            else if (rawProc.includes('OFTALMO')) targetCbo = '225265';
            else if (rawProc.includes('OTORRINO')) targetCbo = '225275';
            else if (rawProc.includes('ENDOCRINO') || rawProc.includes('METABOL')) targetCbo = '225155';
            else if (rawProc.includes('NEUROCIRURG')) targetCbo = '225260';
            else if (rawProc.includes('NEUROLOG')) targetCbo = '225112';
            else if (rawProc.includes('GASTRO')) targetCbo = '225165';
            else if (rawProc.includes('REUMATO')) targetCbo = '225136';
            else if (rawProc.includes('ANGIOLOG') || rawProc.includes('VASCULAR')) targetCbo = '225203';
            else if (rawProc.includes('INFECTO')) targetCbo = '225103';
            else if (rawProc.includes('PNEUMO')) targetCbo = '225127';
            else if (rawProc.includes('NEFROLOG')) targetCbo = '225109';
            else if (rawProc.includes('GERIAT')) targetCbo = '225180';
            else if (rawProc.includes('HEMATO')) targetCbo = '225185';
            else if (rawProc.includes('MASTOLOG')) targetCbo = '225255';
            else if (rawProc.includes('COLOPROCTO')) targetCbo = '225280';
            else if (rawProc.includes('ALERG') || rawProc.includes('IMUNO')) targetCbo = '225110';
            else if (rawProc.includes('ONCOLOG') || rawProc.includes('CANCER')) targetCbo = '225121';
            else if (rawProc.includes('CIRURGIA GERAL')) targetCbo = '225225';
            else if (rawProc.includes('ENDOSCOP')) targetCbo = '225310';
            else if (rawProc.includes('ULTRASS') || rawProc.includes('TOMOGRAF') || rawProc.includes('RESSON') || rawProc.includes('RADIOLOG') || rawProc.includes('MAMOGRAF')) targetCbo = '225320';
            else if (rawProc.includes('CITOPATOL')) targetCbo = '225305';
            else if (rawProc.includes('ANATOMOPATOL') || rawProc.includes('BIOPSIA')) targetCbo = '225148';
            else if (rawProc.includes('FAMILIA') || rawProc.includes('ESF')) targetCbo = '225130';
            else if (rawProc.includes('GENERALISTA')) targetCbo = '225170';
            else if (rawProc.includes('CLINIC') || rawProc.includes('CONSULTA')) targetCbo = '225125';

            if (targetCbo) {
              const specs = await this.db.select().from(schema.specialties).where(eq(schema.specialties.cbo, targetCbo)).limit(1);
              if (specs.length > 0) specialtyId = specs[0].id;
            }

            if (!specialtyId) {
              const procName = esusData.noProcedimentoInterno.replace(/^CONSULTA\s+(EM|DE)\s+/i, '').trim().split(' ')[0];
              if (procName.length > 3) {
                const specs = await this.db.select().from(schema.specialties).where(ilike(schema.specialties.name, `%${procName}%`));
                if (specs.length > 0) specialtyId = specs[0].id;
              }
            }
          }

          if (!specialtyId) {
             const specs = await this.db.select().from(schema.specialties).where(or(eq(schema.specialties.cbo, '225125'), ilike(schema.specialties.name, `%CLINIC%`))).limit(1);
             if (specs.length > 0) specialtyId = specs[0].id;
             else {
               const firstSpec = await this.db.select().from(schema.specialties).limit(1);
               if (firstSpec.length > 0) specialtyId = firstSpec[0].id;
             }
          }

          let procedureId = null;
          if (esusData.noProcedimentoInterno) {
            console.log("[Auto-Doctor] Buscando procedimento específico:", esusData.noProcedimentoInterno);
            // 1. Busca por correspondência exata do nome
            let procs = await this.db.select()
              .from(schema.procedures)
              .where(ilike(schema.procedures.name, esusData.noProcedimentoInterno.trim()))
              .limit(1);

            // 2. Se não achou exato, busca contendo o nome do procedimento interno
            if (procs.length === 0) {
              procs = await this.db.select()
                .from(schema.procedures)
                .where(ilike(schema.procedures.name, `%${esusData.noProcedimentoInterno.trim()}%`))
                .limit(1);
            }

            // 3. Se ainda não achou, busca pela palavra-chave da especialidade (ex: "UROLOGIA", "NEUROLOGIA")
            if (procs.length === 0) {
              const procTerm = esusData.noProcedimentoInterno
                .replace(/^CONSULTA\s+(EM|DE)\s+/i, '')
                .trim()
                .split(' ')[0];
              if (procTerm.length > 3) {
                procs = await this.db.select()
                  .from(schema.procedures)
                  .where(ilike(schema.procedures.name, `%${procTerm}%`))
                  .limit(1);
              }
            }

            if (procs.length > 0) {
              procedureId = procs[0].id;
              console.log("[Auto-Doctor] Procedimento vinculado com sucesso:", procs[0].name);
            }
          }

          if (specialtyId) {
             console.log("[Auto-Doctor] Especialidade encontrada. Criando médico...");
             
             const formattedCpf = docCpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
             
             let hcPayload = null;
             if (docCnes) {
                try {
                   const hcRes = await this.healthCentersService.searchCnes({ cnes: docCnes });
                   if (hcRes && hcRes.estabelecimentos && hcRes.estabelecimentos.length > 0) {
                      hcPayload = hcRes.estabelecimentos[0];
                   }
                } catch(e) {
                   console.log("[Auto-Doctor] Falha ao buscar unidade no integra-sus, usando fallback...");
                }
             }
             
             if (!hcPayload && docCnes) {
                hcPayload = {
                   coCnes: docCnes,
                   noFantasia: esusData.noEstabelecimentoExecutante || "UNIDADE DE SAÚDE"
                };
             }

             await this.doctorsService.create({
                name: esusData.noProfissionalExecutante,
                cpf: formattedCpf,
                cns: esusData.nuCnsProfissionalExecutante,
                attendanceType: esusData.coModulo === 4 ? 'AMBULATORIAL' : 'AMBOS',
                specialties: [specialtyId],
                procedures: procedureId ? [procedureId] : [],
                healthCenter: hcPayload
             });
             console.log("[Auto-Doctor] Médico criado com sucesso!");
          } else {
             console.log("[Auto-Doctor] Abortado: specialtyId não encontrada. O médico não pode ser salvo sem uma especialidade.");
          }
        } catch (e) {
          console.error('[Auto-Doctor] Falhou:', e.message, e.stack);
        }
      }
  }

}
