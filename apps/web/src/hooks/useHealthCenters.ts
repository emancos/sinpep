import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { useAuthStore } from '../store/useAuthStore';
import type { PaginationParams, PaginatedResponse } from './types';

export interface HealthCenter {
    id: string;
    name: string;
    cnes?: string;
    address?: string;
    nurseName?: string;
    stSolicitante?: boolean;
    stExecutante?: boolean;
    healthAgents?: any[];
    isActive: boolean;
    createdAt: string;
    updatedAt: string;
}

export function isUbsOrPsfHealthCenter(hc?: { name?: string | null; noFantasia?: string | null }): boolean {
    const raw = `${hc?.name || ''} ${hc?.noFantasia || ''}`
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase();
    return /\b(UBS|PSF|USF|ESF)\b|UNIDADE\s+BASICA|POSTO\s+DE\s+SAUDE/.test(raw);
}

export const useHealthCenters = (params: PaginationParams, options?: { enabled?: boolean }) => {
    const token = useAuthStore((state) => state.token);

    return useQuery<PaginatedResponse<HealthCenter>>({
        queryKey: ['health-centers', params],
        queryFn: async () => {
            const response = await api.get('/health-centers', { params });
            return response.data;
        },
        enabled: !!token && (options?.enabled ?? true),
        staleTime: 1000 * 60 * 5,
    });
};

export const useDeleteHealthCenter = () => {
    const queryClient = useQueryClient();

    return useMutation<void, Error, string>({
        mutationFn: async (id) => {
            await api.delete(`/health-centers/${id}`);
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['health-centers'] });
            queryClient.invalidateQueries({ queryKey: ['patients'] });
            queryClient.invalidateQueries({ queryKey: ['requests'] });
        },
    });
};

export const useHealthCenter = (id: string) => {
    const token = useAuthStore((state) => state.token);

    return useQuery<HealthCenter & { healthAgents: any[]; patients: any[] }>({
        queryKey: ['health-centers', id],
        queryFn: async () => {
            const response = await api.get(`/health-centers/${id}`);
            return response.data;
        },
        enabled: !!token && !!id,
    });
};

export const useCreateHealthCenter = () => {
    const queryClient = useQueryClient();

    return useMutation<HealthCenter, Error, Partial<HealthCenter>>({
        mutationFn: async (data) => {
            const response = await api.post('/health-centers', data);
            return response.data;
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['health-centers'] });
        },
    });
};

export const useUpdateHealthCenter = () => {
    const queryClient = useQueryClient();

    return useMutation<HealthCenter, Error, { id: string; data: Partial<HealthCenter> }>({
        mutationFn: async ({ id, data }) => {
            const response = await api.put(`/health-centers/${id}`, data);
            return response.data;
        },
        onSuccess: (_, { id }) => {
            queryClient.invalidateQueries({ queryKey: ['health-centers'] });
            queryClient.invalidateQueries({ queryKey: ['health-centers', id] });
        },
    });
};

export const useToggleHealthCenterActive = () => {
    const queryClient = useQueryClient();

    return useMutation<void, Error, string>({
        mutationFn: async (id: string) => {
            await api.patch(`/health-centers/${id}/toggle-active`, {});
        },
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['health-centers'] });
        },
    });
};
