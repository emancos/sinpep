import { BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as schema from '../database';

export const DAY_MAP: Record<number, string> = {
  0: 'DOMINGO',
  1: 'SEGUNDA',
  2: 'TERCA',
  3: 'QUARTA',
  4: 'QUINTA',
  5: 'SEXTA',
  6: 'SABADO',
};

  /**
   * Helper: Converte string HH:mm para minutos totais desde 00:00
   */
export function timeToMinutes(timeStr: string): number {
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  }

  /**
   * Helper: Converte minutos totais desde 00:00 para string HH:mm
   */
export function minutesToTime(totalMinutes: number): string {
    const hours = Math.floor(totalMinutes / 60) % 24;
    const mins = totalMinutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
  }

  /**
   * Helper: Gera token alfanumérico seguro para chave de confirmação (ex: 8 dígitos)
   */
export function generateConfirmationToken(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let token = '';
    for (let i = 0; i < 8; i++) {
      token += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return token;
  }

  /**
   * Helper: Verifica compatibilidade semântica e por radical entre Especialidade/CBO e Procedimento de Consulta
   */
export function isProcedureCompatibleWithSpecialty(
    procedureName: string,
    specialtyName: string,
    cbo?: string | null,
  ): boolean {
    const normProc = procedureName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();
    const normSpec = specialtyName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();

    // Mapeamento direto de CBOs conhecidos para raízes de procedimentos de consulta
    const directMap: Record<string, string[]> = {
      '225135': ['DERMATO'], // Dermatologia
      '225120': ['CARDIO'], // Cardiologia
      '225112': ['NEURO'], // Neurologia
      '225285': ['UROLO'], // Urologia
      '225136': ['REUMATO'], // Reumatologia
      '225203': ['ANGIO', 'VASCULAR'], // Angiologia
      '225270': ['ORTOPED', 'TRAUMATO'], // Ortopedia
      '225180': ['GERIAT'], // Geriatria
      '225155': ['ENDOCRINO'], // Endocrinologia
      '225165': ['GASTRO'], // Gastroenterologia
      '225225': ['OFTALMO'], // Oftalmologia
      '225275': ['OTORRINO'], // Otorrinolaringologia
      '225124': ['PEDIAT'], // Pediatria
      '225133': ['PSIQUIAT'], // Psiquiatria
      '225250': ['GINECO', 'OBSTETR'], // Ginecologia / Obstetrícia
      '225125': ['CLINIC', 'GERAL'], // Clínica Médica
    };

    if (cbo && directMap[cbo]) {
      if (directMap[cbo].some((term) => normProc.includes(term))) {
        return true;
      }
    }

    // Extrai radicais significativos da especialidade (ex: CARDIOLOGISTA -> CARDIOLOG)
    const words = normSpec
      .replace(/\b(MEDICO|MEDICA|CIRURGIAO|CIRURGIA|CLINICO|ESPECIALISTA|DE|DA|DO|DOS|DAS|E|EM)\b/g, ' ')
      .split(/\s+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 3);

    for (const word of words) {
      let root = word;
      if (root.endsWith('ISTA') || root.endsWith('LOGO') || root.endsWith('LOGA')) {
        root = root.slice(0, -4);
      } else if (root.endsWith('ICO') || root.endsWith('ICA')) {
        root = root.slice(0, -3);
      } else if (root.endsWith('IA')) {
        root = root.slice(0, -2);
      }
      if (root.length >= 3 && normProc.includes(root)) {
        return true;
      }
    }

    return false;
  }

  /**
   * Helper: Verifica se o médico está vinculado a uma unidade de saúde (diretamente ou via userHealthCenters)
   */
export function isDoctorInCenter(d: any, centerId: string): boolean {
    if (!d || !centerId) return false;
    if (d.user?.healthCenterId === centerId) return true;
    if (d.user?.userHealthCenters?.some((uhc: any) => uhc.healthCenterId === centerId)) return true;
    return false;
  }

  /**
   * Helper: Verifica se o médico está habilitado/autorizado a realizar um procedimento
   */
export function isDoctorAllowedForProcedure(
    doctor: any,
    procedure: { id: string; name: string; procedureGroupId?: string | null },
    scheduleType: string,
  ): boolean {
    if (!doctor || !procedure) return false;

    // 1. Vínculo explícito em doctorProcedures tem prioridade máxima
    const isExplicit = doctor.doctorProcedures?.some(
      (dp: any) => dp.procedureId === procedure.id,
    );
    if (isExplicit) return true;

    // 1b. Vínculo explícito via grupo de procedimentos (doctorProcedureGroups)
    if (
      procedure.procedureGroupId &&
      doctor.doctorProcedureGroups?.some(
        (dpg: any) => dpg.procedureGroupId === procedure.procedureGroupId,
      )
    ) {
      return true;
    }

    // 2. Para CONSULTA: verifica compatibilidade semântica com as especialidades/CBOs do profissional
    if (scheduleType === 'CONSULTA') {
      const docSpecs = doctor.doctorSpecialties?.map((ds: any) => ds.specialty) || [];
      return docSpecs.some((spec: any) =>
        isProcedureCompatibleWithSpecialty(procedure.name, spec.name, spec.cbo),
      );
    }

    // 3. Para EXAME ou PROCEDIMENTO:
    // Se o profissional tiver procedimentos cadastrados especificamente, restringe estritamente a eles
    if (doctor.doctorProcedures && doctor.doctorProcedures.length > 0) {
      return false;
    }

    // Se não tiver procedimentos restritos, verifica compatibilidade semântica com a especialidade
    const docSpecs = doctor.doctorSpecialties?.map((ds: any) => ds.specialty) || [];
    if (docSpecs.length > 0) {
      return docSpecs.some((spec: any) =>
        isProcedureCompatibleWithSpecialty(procedure.name, spec.name, spec.cbo),
      );
    }

    return true;
  }

export function validateTurnCapacity(
    startTime: string,
    endTime: string,
    firstTimeQty: number,
    firstTimeMins: number,
    returnQty: number,
    returnMins: number,
    regulatorQty: number,
    regulatorMins: number,
  ) {
    const startMins = timeToMinutes(startTime);
    const endMins = timeToMinutes(endTime);
    const turnMinutes = endMins - startMins;

    if (turnMinutes <= 0) {
      throw new BadRequestException('O horário final deve ser posterior ao horário inicial.');
    }

    const totalConfiguredMinutes =
      (firstTimeQty || 0) * (firstTimeMins || 0) +
      (returnQty || 0) * (returnMins || 0) +
      (regulatorQty || 0) * (regulatorMins || 0);

    if (totalConfiguredMinutes > turnMinutes) {
      const formatTime = (mins: number) => {
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return h > 0 ? `${h}h${m > 0 ? ` ${m}min` : ''}` : `${m}min`;
      };

      throw new BadRequestException(
        `A soma do tempo de atendimento configurado para as vagas (${formatTime(totalConfiguredMinutes)} - ${totalConfiguredMinutes} min) excede o intervalo total do turno (${formatTime(turnMinutes)} - ${turnMinutes} min). É necessário aumentar o intervalo de tempo entre a hora inicial e hora final da escala ou diminuir o tempo de atendimento por vaga.`,
      );
    }
  }

  /**
   * 3. Gerador de Slots/Vagas Recorrentes com Quebra Automática em Blocos Contínuos
   */
export function generateSlots(
    scheduleId: string,
    startDateStr: string,
    endDateStr: string,
    startTimeStr: string,
    endTimeStr: string,
    daysOfWeek: string[],
    firstTimeQty: number,
    firstTimeMins: number,
    returnQty: number,
    returnMins: number,
    regulatorQty: number,
    regulatorMins: number,
    autoSlotSplit: boolean,
    blockedDates: string[] = [],
  ) {
    const slots: Array<typeof schema.scheduleSlots.$inferInsert> = [];
    const now = new Date().toISOString();

    const start = new Date(`${startDateStr}T00:00:00`);
    const end = new Date(`${endDateStr}T00:00:00`);

    const current = new Date(start);

    while (current <= end) {
      const year = current.getFullYear();
      const month = String(current.getMonth() + 1).padStart(2, '0');
      const day = String(current.getDate()).padStart(2, '0');
      const dateStr = `${year}-${month}-${day}`;

      const dayOfWeekName = DAY_MAP[current.getDay()];

      if (daysOfWeek.includes(dayOfWeekName) && !blockedDates.includes(dateStr)) {
        let currentSlotMinutes = timeToMinutes(startTimeStr);

        // Bloco 1: PRIMEIRA_VEZ
        for (let i = 0; i < firstTimeQty; i++) {
          const slotTime = autoSlotSplit ? minutesToTime(currentSlotMinutes) : startTimeStr;
          slots.push({
            id: randomUUID(),
            scheduleId,
            date: dateStr,
            time: slotTime,
            slotType: 'PRIMEIRA_VEZ',
            status: 'DISPONIVEL',
            createdAt: now,
            updatedAt: now,
          });
          if (autoSlotSplit) {
            currentSlotMinutes += firstTimeMins || 15;
          }
        }

        // Bloco 2: RETORNO (sequencial contínuo)
        for (let i = 0; i < returnQty; i++) {
          const slotTime = autoSlotSplit ? minutesToTime(currentSlotMinutes) : startTimeStr;
          slots.push({
            id: randomUUID(),
            scheduleId,
            date: dateStr,
            time: slotTime,
            slotType: 'RETORNO',
            status: 'DISPONIVEL',
            createdAt: now,
            updatedAt: now,
          });
          if (autoSlotSplit) {
            currentSlotMinutes += returnMins || 10;
          }
        }

        // Bloco 3: RESERVA_REGULADOR (ao final do turno)
        for (let i = 0; i < regulatorQty; i++) {
          const slotTime = autoSlotSplit ? minutesToTime(currentSlotMinutes) : startTimeStr;
          slots.push({
            id: randomUUID(),
            scheduleId,
            date: dateStr,
            time: slotTime,
            slotType: 'RESERVA_REGULADOR',
            status: 'DISPONIVEL',
            createdAt: now,
            updatedAt: now,
          });
          if (autoSlotSplit) {
            currentSlotMinutes += regulatorMins || 15;
          }
        }
      }

      current.setDate(current.getDate() + 1);
    }

    return slots;
  }

  /**
   * 4. Listagem de Agendas com Filtros e Permissão de Coordenador
   */
