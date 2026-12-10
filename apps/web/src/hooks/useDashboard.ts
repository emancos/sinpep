import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { useAuthStore } from '../store/useAuthStore';
import { toast } from 'sonner';

export interface DashboardNotice {
  id: string;
  title: string;
  content: string;
  type: 'INFO' | 'WARNING' | 'URGENT';
  scope: 'GLOBAL' | 'HEALTH_CENTER';
  healthCenterId?: string | null;
  authorId: string;
  isPinned: boolean;
  isActive: boolean;
  expiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
  authorName: string;
  authorAvatar?: string | null;
  healthCenterName?: string | null;
}

export interface CreateNoticePayload {
  title: string;
  content: string;
  type?: 'INFO' | 'WARNING' | 'URGENT';
  scope?: 'GLOBAL' | 'HEALTH_CENTER';
  healthCenterId?: string | null;
  isPinned?: boolean;
  expiresAt?: string | null;
}

export interface UpdateNoticePayload {
  title?: string;
  content?: string;
  type?: 'INFO' | 'WARNING' | 'URGENT';
  scope?: 'GLOBAL' | 'HEALTH_CENTER';
  healthCenterId?: string | null;
  isPinned?: boolean;
  isActive?: boolean;
  expiresAt?: string | null;
}

export interface DashboardSummaryResponse {
  profile: string;
  kpis: Record<string, any>;
  charts?: Record<string, any>;
  alerts?: any[];
  recentItems?: any[];
  recentScheduled?: any[];
  todayFlow?: Record<string, any>;
  activeSchedules?: any[];
  activeRooms?: any[];
  doctorInfo?: any;
  recentRecords?: any[];
}

export function useDashboardSummary() {
  const token = useAuthStore((state) => state.token);
  const activeProfile = useAuthStore((state) => state.activeProfile);

  return useQuery<DashboardSummaryResponse>({
    queryKey: ['dashboard-summary', activeProfile?.id || 'default'],
    queryFn: async () => {
      const { data } = await api.get<DashboardSummaryResponse>('/dashboard/summary');
      return data;
    },
    enabled: !!token,
    staleTime: 30000,
    retry: 1,
  });
}

export function useDashboardNotices() {
  const token = useAuthStore((state) => state.token);

  return useQuery<DashboardNotice[]>({
    queryKey: ['dashboard-notices'],
    queryFn: async () => {
      const { data } = await api.get<DashboardNotice[]>('/dashboard/notices');
      return data;
    },
    enabled: !!token,
    staleTime: 60000,
  });
}

export function useCreateNotice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: CreateNoticePayload) => {
      const { data } = await api.post('/dashboard/notices', payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard-notices'] });
      toast.success('Aviso publicado com sucesso no mural!');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Falha ao publicar aviso.');
    },
  });
}

export function useUpdateNotice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: UpdateNoticePayload }) => {
      const { data } = await api.put(`/dashboard/notices/${id}`, payload);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard-notices'] });
      toast.success('Aviso atualizado com sucesso.');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Falha ao atualizar aviso.');
    },
  });
}

export function useDeleteNotice() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { data } = await api.delete(`/dashboard/notices/${id}`);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['dashboard-notices'] });
      toast.success('Aviso removido do mural.');
    },
    onError: (err: any) => {
      toast.error(err.response?.data?.message || 'Falha ao remover aviso.');
    },
  });
}
