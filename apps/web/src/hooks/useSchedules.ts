import { useQuery, useMutation, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import api from '../services/api';
import { queryEsusOpenSearch } from '../services/esusClient';
import { useAuthStore } from '../store/useAuthStore';

export interface ProcedureGroupItem {
  id: string;
  name: string;
  groupCode?: string | null;
  label: string;
  hasQuota?: boolean;
  quotaTotal?: number;
  procedures: { id: string; code: string; name: string; label: string; hasQuota?: boolean; quotaTotal?: number }[];
}

export interface ScheduleDependencies {
  healthCenters: { id: string; name: string; cnes: string; label: string }[];
  procedureGroups: ProcedureGroupItem[];
  procedures: { id: string; code: string; name: string; procedureGroupId?: string; label: string; hasQuota?: boolean; quotaTotal?: number }[];
  doctors: { id: string; name: string; crm: string; label: string }[];
  cbos: { cbo: string; specialtyId: string; name: string; label: string }[];
}

export interface ScheduleSlot {
  id: string;
  scheduleId: string;
  date: string;
  time: string;
  slotType: 'PRIMEIRA_VEZ' | 'RETORNO' | 'RESERVA_REGULADOR';
  status: 'DISPONIVEL' | 'AGENDADO' | 'CANCELADO' | 'BLOQUEADO';
  regulationRequestId?: string | null;
  patientId?: string | null;
  bookedByUserId?: string | null;
  bookedAt?: string | null;
  isProcedureDisabled?: boolean;
  disabledReason?: string | null;
  patient?: { id: string; name: string; cpf?: string; cns?: string };
  regulationRequest?: { id: string; protocolNumber: string };
  bookedByUser?: { id: string; name: string };
  schedule?: {
    id: string;
    scheduleType?: 'CONSULTA' | 'EXAME' | 'PROCEDIMENTO';
    procedureGroupId?: string | null;
    enabledProcedureIds?: string[];
    executingHealthCenter?: { id: string; name: string; cnes: string };
    procedure?: { id: string; code: string; name: string };
    procedureGroup?: { id: string; name: string; groupCode?: string | null };
    doctor?: { id: string; user?: { name: string } };
  };
}

export interface Schedule {
  id: string;
  executingHealthCenterId: string;
  scheduleType?: 'CONSULTA' | 'EXAME' | 'PROCEDIMENTO';
  procedureId?: string | null;
  procedureGroupId?: string | null;
  doctorId: string;
  cbo: string;
  enabledProcedureIds?: string[];
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  daysOfWeek: string[];
  firstTimeQuantity: number;
  firstTimeMinutes: number;
  returnQuantity: number;
  returnMinutes: number;
  regulatorReservedQuantity: number;
  regulatorReservedMinutes: number;
  autoSlotSplit: boolean;
  isLocalSchedule: boolean;
  isActive: boolean;
  notes?: string | null;
  blockedDates?: string[];
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  executingHealthCenter?: { id: string; name: string; cnes: string };
  procedure?: { id: string; code: string; name: string };
  procedureGroup?: { id: string; name: string; groupCode?: string | null; procedures?: { id: string; name: string; code: string }[] };
  doctor?: { id: string; crm: string; crmState: string; user?: { name: string } };
  createdByUser?: { id: string; name: string };
  slots?: ScheduleSlot[];
  totalSlots?: number;
  bookedSlots?: number;
  availableSlots?: number;
}

export function useScheduleDependencies(filters: {
  healthCenterId?: string;
  procedureId?: string;
  procedureGroupId?: string;
  doctorId?: string;
  cbo?: string;
  scheduleType?: 'CONSULTA' | 'EXAME' | 'PROCEDIMENTO';
}) {
  const token = useAuthStore((state) => state.token);

  return useQuery<ScheduleDependencies>({
    queryKey: ['schedule-dependencies', filters],
    queryFn: async () => {
      const res = await api.get('/schedules/dependencies', {
        params: filters,
      });
      return res.data;
    },
    enabled: !!token,
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
    retry: 1,
  });
}

export function useSchedules(query?: {
  healthCenterId?: string;
  procedureId?: string;
  doctorId?: string;
  activeOnly?: string;
}) {
  const token = useAuthStore((state) => state.token);

  return useQuery<Schedule[]>({
    queryKey: ['schedules', query],
    queryFn: async () => {
      const res = await api.get('/schedules', { params: query });
      return res.data;
    },
    enabled: !!token,
  });
}

export function useSchedule(id: string) {
  const token = useAuthStore((state) => state.token);

  return useQuery<Schedule>({
    queryKey: ['schedule', id],
    queryFn: async () => {
      const res = await api.get(`/schedules/${id}`);
      return res.data;
    },
    enabled: !!token && !!id,
  });
}

export function useCreateSchedule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: any) => {
      const res = await api.post('/schedules', data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['schedules'] });
    },
  });
}

export function useUpdateSchedule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: any }) => {
      const res = await api.put(`/schedules/${id}`, data);
      return res.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['schedules'] });
      queryClient.invalidateQueries({ queryKey: ['schedule', variables.id] });
      queryClient.invalidateQueries({ queryKey: ['reception-schedule'] });
      queryClient.invalidateQueries({ queryKey: ['regulation-inbox'] });
    },
  });
}

export function useToggleScheduleActive() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const res = await api.patch(`/schedules/${id}/toggle-active`, {});
      return res.data;
    },
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: ['schedules'] });
      queryClient.invalidateQueries({ queryKey: ['schedule', id] });
    },
  });
}

export function useToggleBlockDate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, date }: { id: string; date: string }) => {
      const res = await api.patch(`/schedules/${id}/toggle-block-date`, { date });
      return res.data;
    },
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['schedules'] });
      queryClient.invalidateQueries({ queryKey: ['schedule', variables.id] });
    },
  });
}

export function useDeleteSchedule() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const res = await api.delete(`/schedules/${id}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['schedules'] });
      queryClient.invalidateQueries({ queryKey: ['regulation-inbox'] });
      queryClient.invalidateQueries({ queryKey: ['regulation-solicitor'] });
    },
  });
}

export function useAvailableSlots(
  procedureId?: string,
  filters?: {
    procedureGroupId?: string;
    executingHealthCenterId?: string;
    date?: string;
  },
) {
  const token = useAuthStore((state) => state.token);

  return useQuery<ScheduleSlot[]>({
    queryKey: ['available-slots', procedureId, filters],
    queryFn: async () => {
      if (!procedureId && !filters?.procedureGroupId) return [];
      const res = await api.get('/schedules/available-slots', {
        params: {
          procedureId: procedureId || undefined,
          procedureGroupId: filters?.procedureGroupId || undefined,
          executingHealthCenterId: filters?.executingHealthCenterId || undefined,
          date: filters?.date || undefined,
        },
      });
      return res.data;
    },
    enabled: !!token && (!!procedureId || !!filters?.procedureGroupId),
  });
}

export function useBookSlot() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ slotId, regulationRequestId }: { slotId: string; regulationRequestId: string }) => {
      const res = await api.post('/schedules/book-slot', { slotId, regulationRequestId });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['schedules'] });
      queryClient.invalidateQueries({ queryKey: ['available-slots'] });
      queryClient.invalidateQueries({ queryKey: ['regulation-inbox'] });
      queryClient.invalidateQueries({ queryKey: ['regulation-solicitor'] });
    },
  });
}

export interface ScheduleConflictItem {
  source: 'SINPEP' | 'ESUS';
  severity: 'BLOCKING' | 'WARNING';
  title: string;
  message: string;
  details?: any;
}

export interface ScheduleConflictCheckResult {
  hasBlockingConflict: boolean;
  hasWarning: boolean;
  conflicts: ScheduleConflictItem[];
}

export function useCheckScheduleConflicts(params: {
  doctorId?: string;
  doctorName?: string;
  doctorCns?: string;
  doctorCpf?: string;
  startDate?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
  daysOfWeek?: string[];
  excludeScheduleId?: string;
}) {
  const token = useAuthStore((state) => state.token);
  const isEnabled =
    Boolean(token) &&
    Boolean(params.doctorId) &&
    Boolean(params.startDate) &&
    Boolean(params.endDate) &&
    Boolean(params.startTime) &&
    Boolean(params.endTime) &&
    Boolean(params.daysOfWeek && params.daysOfWeek.length > 0);

  return useQuery<ScheduleConflictCheckResult>({
    queryKey: ['schedule-conflicts', params],
    queryFn: async () => {
      let esusHits: any[] = [];
      const queryTerms: any[] = [];
      if (params.doctorCns) queryTerms.push({ term: { nuCnsProfissionalExecutante: params.doctorCns } });
      if (params.doctorCpf) queryTerms.push({ term: { nuCpfProfissionalExecutante: params.doctorCpf } });
      if (params.doctorName) queryTerms.push({ match_phrase: { noProfissionalExecutante: params.doctorName } });

      if (queryTerms.length > 0 && params.startDate && params.endDate) {
        try {
          const esusData = await queryEsusOpenSearch<{ hits?: { hits?: any[] } }>(
            {
              size: 200,
              query: {
                bool: {
                  must: [
                    { bool: { should: queryTerms, minimum_should_match: 1 } },
                    { range: { dtMarcacao: { gte: params.startDate, lte: params.endDate, format: 'yyyy-MM-dd' } } },
                  ],
                },
              },
            },
            'schedules',
            { timeout: 5000 },
          );
          esusHits = Array.isArray(esusData?.hits?.hits) ? esusData.hits.hits : [];
        } catch {
          esusHits = [];
        }
      }

      const res = await api.post('/schedules/check-conflicts', {
        doctorId: params.doctorId,
        startDate: params.startDate,
        endDate: params.endDate,
        startTime: params.startTime,
        endTime: params.endTime,
        daysOfWeek: params.daysOfWeek,
        excludeScheduleId: params.excludeScheduleId,
        esusHits,
      });
      return res.data;
    },
    enabled: isEnabled,
    staleTime: 5 * 1000,
  });
}
