import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';

export interface Specialty {
  id: string;
  cbo?: string;
  name: string;
  description?: string;
  isActive: boolean;
}

export function useSpecialties(params?: any) {
  return useQuery({
    queryKey: ['specialties', params],
    queryFn: async () => {
      const queryParams =
        typeof params === 'boolean'
          ? { includeInactive: params, limit: 1000 }
          : { limit: 1000, ...params };

      const { data } = await api.get<{ data: Specialty[]; total: number }>('/specialties', {
        params: queryParams,
      });
      return data;
    },
  });
}

export function useSpecialty(id?: string) {
  return useQuery({
    queryKey: ['specialties', id],
    queryFn: async () => {
      if (!id) return null;
      const { data } = await api.get<Specialty>(`/specialties/${id}`);
      return data;
    },
    enabled: !!id,
  });
}

export function useCreateSpecialty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: Partial<Specialty>) => {
      const res = await api.post('/specialties', data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['specialties'] });
    },
  });
}

export function useUpdateSpecialty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: Partial<Specialty> & { id: string }) => {
      const res = await api.patch(`/specialties/${id}`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['specialties'] });
    },
  });
}

export function useToggleSpecialtyActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await api.patch(`/specialties/${id}/toggle-active`, {});
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['specialties'] });
    },
  });
}

export function useDeleteSpecialty() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await api.delete(`/specialties/${id}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['specialties'] });
    },
  });
}
