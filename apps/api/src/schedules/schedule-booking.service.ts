import {
  Injectable,
  Inject,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, and, or, asc, inArray, gte } from 'drizzle-orm';
import { randomUUID } from 'crypto';
import * as schema from '../database';
import { BookSlotDto } from './dto/book-slot.dto';
import { generateConfirmationToken } from './schedule-slots.util';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';

@Injectable()
export class ScheduleBookingService {
  constructor(
    @Inject('DATABASE_CONNECTION')
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async getAvailableSlots(
    user: AuthenticatedUser,
    procedureId?: string,
    filters?: {
      procedureGroupId?: string;
      executingHealthCenterId?: string;
      date?: string;
    },
  ) {
    const isAdmin = user.permissions.includes('admin:access') || user.activeProfileName === 'Administrador';
    const isRegulator = user.activeProfileName?.includes('Regulador') || user.permissions.includes('regulation-operator:read');
    const isCoordinator = !isAdmin && !isRegulator && user.activeProfileName === 'Coordenador de Unidade';
    const isSolicitor = !isAdmin && !isRegulator && (user.activeProfileName?.includes('Solicitante') || user.permissions.includes('regulation-solicitor:read'));

    let targetProcedure: any = null;
    let targetGroupId = filters?.procedureGroupId;

    if (procedureId) {
      targetProcedure = await this.db.query.procedures.findFirst({
        where: eq(schema.procedures.id, procedureId),
      });
      if (targetProcedure?.procedureGroupId) {
        targetGroupId = targetProcedure.procedureGroupId;
      }
    }

    const procConditions = [];
    if (procedureId) {
      procConditions.push(eq(schema.schedules.procedureId, procedureId));
    }
    if (targetGroupId) {
      procConditions.push(eq(schema.schedules.procedureGroupId, targetGroupId));
    }

    if (procConditions.length === 0) {
      return [];
    }

    const scheduleConditions = [
      or(...procConditions),
      eq(schema.schedules.isActive, true),
    ];

    if (filters?.executingHealthCenterId) {
      scheduleConditions.push(eq(schema.schedules.executingHealthCenterId, filters.executingHealthCenterId));
    }

    if (isSolicitor) {
      scheduleConditions.push(eq(schema.schedules.isLocalSchedule, false));
    }

    if (isCoordinator && user.healthCenterId) {
      scheduleConditions.push(eq(schema.schedules.executingHealthCenterId, user.healthCenterId));
    }

    const schedules = await this.db.query.schedules.findMany({
      where: and(...scheduleConditions),
      with: {
        executingHealthCenter: true,
        procedure: true,
        procedureGroup: true,
        doctor: {
          with: { user: true },
        },
      },
    });

    if (schedules.length === 0) {
      return [];
    }

    const scheduleIds = schedules.map((s) => s.id);
    const todayStr = new Date().toISOString().split('T')[0];

    const slotConditions = [
      inArray(schema.scheduleSlots.scheduleId, scheduleIds),
      eq(schema.scheduleSlots.status, 'DISPONIVEL'),
      gte(schema.scheduleSlots.date, todayStr),
    ];

    if (filters?.date) {
      slotConditions.push(eq(schema.scheduleSlots.date, filters.date));
    }

    const slots = await this.db.query.scheduleSlots.findMany({
      where: and(...slotConditions),
      with: {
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
      orderBy: [asc(schema.scheduleSlots.date), asc(schema.scheduleSlots.time)],
      limit: 100,
    });

    return slots.map((slot) => {
      const sch = slot.schedule;
      let isProcedureDisabled = false;
      let disabledReason: string | null = null;

      if (sch.procedureGroupId && sch.enabledProcedureIds && sch.enabledProcedureIds.length > 0) {
        if (procedureId && !sch.enabledProcedureIds.includes(procedureId)) {
          isProcedureDisabled = true;
          disabledReason = `O procedimento solicitado (${targetProcedure?.name || 'não identificado'}) foi desmarcado na oferta desta escala de atendimento pelo gestor.`;
        }
      }

      return {
        ...slot,
        isProcedureDisabled,
        disabledReason,
      };
    });
  }

  async bookSlot(dto: BookSlotDto, user: AuthenticatedUser) {
    const slot = await this.db.query.scheduleSlots.findFirst({
      where: eq(schema.scheduleSlots.id, dto.slotId),
      with: {
        schedule: {
          with: {
            executingHealthCenter: true,
            procedureGroup: true,
            doctor: { with: { user: true } },
          },
        },
      },
    });

    if (!slot) {
      throw new NotFoundException('Vaga não encontrada.');
    }

    if (slot.status !== 'DISPONIVEL') {
      throw new BadRequestException('Esta vaga já foi preenchida ou está indisponível.');
    }

    const request = await this.db.query.regulationRequests.findFirst({
      where: eq(schema.regulationRequests.id, dto.regulationRequestId),
      with: {
        patient: true,
        procedure: true,
      },
    });

    if (!request) {
      throw new NotFoundException('Requisição de regulação não encontrada.');
    }

    if (
      slot.schedule.procedureGroupId &&
      slot.schedule.enabledProcedureIds &&
      slot.schedule.enabledProcedureIds.length > 0 &&
      request.procedureId &&
      !slot.schedule.enabledProcedureIds.includes(request.procedureId)
    ) {
      throw new BadRequestException(
        'Este agendamento não pode ser realizado pois o procedimento solicitado foi desabilitado na configuração desta escala de atendimento.',
      );
    }

    const isCoordinator = user.activeProfileName === 'Coordenador de Unidade';
    if (isCoordinator && user.healthCenterId && slot.schedule.executingHealthCenterId !== user.healthCenterId) {
      throw new ForbiddenException('Coordenadores só podem agendar vagas da sua unidade executante.');
    }

    const now = new Date().toISOString();
    const confirmationToken = request.confirmationToken || generateConfirmationToken();
    const doctorName = slot.schedule.doctor?.user?.name || 'Profissional';
    const unitName = slot.schedule.executingHealthCenter?.name || 'Unidade Executante';

    await this.db
      .update(schema.scheduleSlots)
      .set({
        status: 'AGENDADO',
        regulationRequestId: request.id,
        patientId: request.patientId,
        bookedByUserId: user.id,
        bookedAt: now,
        updatedAt: now,
      })
      .where(eq(schema.scheduleSlots.id, slot.id));

    await this.db
      .update(schema.regulationRequests)
      .set({
        status: 'AGENDADA',
        executingHealthCenterId: slot.schedule.executingHealthCenterId,
        scheduledDate: slot.date,
        scheduledTime: slot.time,
        confirmationToken,
        scheduledByUserId: user.id,
        updatedAt: now,
      })
      .where(eq(schema.regulationRequests.id, request.id));

    await this.db.insert(schema.regulationStatusHistory).values({
      id: randomUUID(),
      requestId: request.id,
      previousStatus: request.status,
      newStatus: 'AGENDADA',
      justification: `Agendamento confirmado para o dia ${slot.date} às ${slot.time} com ${doctorName} na unidade ${unitName}. Chave de Confirmação: ${confirmationToken}.`,
      actionByUserId: user.id,
      createdAt: now,
    });

    return {
      success: true,
      protocolNumber: request.protocolNumber,
      confirmationToken,
      scheduledDate: slot.date,
      scheduledTime: slot.time,
      executingHealthCenter: unitName,
      doctor: doctorName,
      patient: request.patient?.name,
    };
  }
}
