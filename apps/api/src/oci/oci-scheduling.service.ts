import {
  Injectable,
  Inject,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, and, inArray, asc, gte, lte } from 'drizzle-orm';
import * as schema from '../database/schema';
import { DATABASE_CONNECTION } from '../database/database.constants';
import { RecordOciAbsenceDto, ScheduleOciItemDto } from './dto/oci.dto';
import { doesSlotMatchOciProcedure } from './oci-domain.helpers';

@Injectable()
export class OciSchedulingService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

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
  ): Promise<void> {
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
  }

  /**
   * Registra falta/absenteísmo do paciente em um procedimento da OCI, liberando o slot na agenda.
   */
  async recordItemAbsence(
    episodeId: string,
    itemId: string,
    dto: RecordOciAbsenceDto,
  ): Promise<void> {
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
  }
}
