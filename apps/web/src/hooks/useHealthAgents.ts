import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { useAuthStore } from '../store/useAuthStore';
import type { PaginationParams, PaginatedResponse } from './types';

export interface HealthCenter {
  id: string;
  name: string;
}

export interface HealthAgent {
  id: string;
  name: string;
  phone?: string;
  microArea?: string;
  healthCenterId: string;
  healthCenter: HealthCenter;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface HealthAgentQueryParams extends PaginationParams {
  healthCenterId?: string;
}

export const useHealthAgents = (
  params: HealthAgentQueryParams,
  options?: { enabled?: boolean },
) => {
  const token = useAuthStore((state) => state.token);

  return useQuery<PaginatedResponse<HealthAgent>>({
    queryKey: ['health-agents', params],
    queryFn: async () => {
      const response = await api.get('/health-agents', { params });
      return response.data;
    },
    enabled: !!token && (options?.enabled ?? true),
  });
};

export const useDeleteHealthAgent = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: async (id) => {
      await api.delete(`/health-agents/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-agents'] });
      queryClient.invalidateQueries({ queryKey: ['health-centers'] });
      queryClient.invalidateQueries({ queryKey: ['patients'] });
      queryClient.invalidateQueries({ queryKey: ['requests'] });
    },
  });
};

export const useToggleHealthAgentActive = () => {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: async (id) => {
      await api.patch(`/health-agents/${id}/toggle-active`, {});
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-agents'] });
      queryClient.invalidateQueries({ queryKey: ['health-centers'] });
      queryClient.invalidateQueries({ queryKey: ['patients'] });
    },
  });
};

export const useCreateHealthAgent = () => {
  const queryClient = useQueryClient();

  return useMutation<HealthAgent, Error, Partial<HealthAgent>>({
    mutationFn: async (data) => {
      const response = await api.post('/health-agents', data);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['health-agents'] });
      queryClient.invalidateQueries({ queryKey: ['health-centers'] });
    },
  });
};

export const useUpdateHealthAgent = () => {
  const queryClient = useQueryClient();

  return useMutation<HealthAgent, Error, { id: string; data: Partial<HealthAgent> }>({
    mutationFn: async ({ id, data }) => {
      const response = await api.put(`/health-agents/${id}`, data);
      return response.data;
    },
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: ['health-agents'] });
      queryClient.invalidateQueries({ queryKey: ['health-centers'] });
      queryClient.invalidateQueries({ queryKey: ['health-agents', id] });
    },
  });
};
