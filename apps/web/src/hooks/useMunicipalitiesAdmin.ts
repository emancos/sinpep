import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { useAuthStore } from '../store/useAuthStore';
import type { MunicipalityBranding } from './useMunicipalityBranding';

export function useMunicipalities(search?: string) {
  const token = useAuthStore((state) => state.token);

  return useQuery<MunicipalityBranding[]>({
    queryKey: ['admin-municipalities', search],
    queryFn: async () => {
      const response = await api.get<MunicipalityBranding[]>('/admin/brandings', {
        params: search ? { search } : {},
      });
      return response.data;
    },
    enabled: !!token,
  });
}

export function useCreateMunicipality() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: Partial<MunicipalityBranding>) => {
      const res = await api.post('/admin/brandings', data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-municipalities'] });
      queryClient.invalidateQueries({ queryKey: ['municipality-branding'] });
    },
  });
}

export function useUpdateMunicipality() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<MunicipalityBranding> }) => {
      const res = await api.put(`/admin/brandings/${id}`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-municipalities'] });
      queryClient.invalidateQueries({ queryKey: ['municipality-branding'] });
    },
  });
}

export function useDeleteMunicipality() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const res = await api.delete(`/admin/brandings/${id}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-municipalities'] });
      queryClient.invalidateQueries({ queryKey: ['municipality-branding'] });
    },
  });
}

export function useUploadCoatOfArms() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, file }: { id: string; file: File }) => {
      const formData = new FormData();
      formData.append('file', file);

      const res = await api.post(`/admin/brandings/${id}/coat-of-arms`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-municipalities'] });
      queryClient.invalidateQueries({ queryKey: ['municipality-branding'] });
    },
  });
}
