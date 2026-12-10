import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { useAuthStore } from '../store/useAuthStore';

export interface Doctor {
  id: string;
  name: string;
  cpf?: string;
  cns?: string;
  crm: string;
  crmState: string;
  userId?: string;
  isActive: boolean;
  user?: {
    id: string;
    name: string;
    email: string;
    cpf?: string;
    healthCenter?: any;
  };
  doctorSpecialties?: {
    specialtyId: string;
    specialty: {
      id: string;
      name: string;
    };
  }[];
  attendanceType?: string;
  doctorProcedures?: {
    procedureId: string;
    procedure: {
      id: string;
      name: string;
    }
  }[];
  doctorProcedureGroups?: {
    procedureGroupId: string;
    procedureGroup: {
      id: string;
      name: string;
      procedures?: {
        id: string;
        name: string;
      }[];
    };
  }[];
}

export function useDoctors(params?: any) {
  const token = useAuthStore((state) => state.token);
  return useQuery({
    queryKey: ['doctors', params],
    queryFn: async () => {
      const { data } = await api.get<{ data: Doctor[]; total: number }>('/doctors', { params });
      return data;
    },
    enabled: !!token,
  });
}

export function useDoctor(id?: string) {
  const token = useAuthStore((state) => state.token);
  return useQuery({
    queryKey: ['doctors', id],
    queryFn: async () => {
      if (!id) return null;
      const { data } = await api.get<Doctor>(`/doctors/${id}`);
      return data;
    },
    enabled: !!token && !!id,
  });
}

export function useCurrentDoctor() {
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  return useQuery({
    queryKey: ['doctors', 'me', user?.id],
    queryFn: async () => {
      if (!token || !user?.id) return null;
      try {
        const { data } = await api.get<Doctor | null>('/doctors/me');
        return data || null;
      } catch {
        return null;
      }
    },
    enabled: !!token && !!user?.id,
  });
}


export function useCreateDoctor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: Partial<Doctor> & { specialties?: string[] }) => {
      const res = await api.post('/doctors', data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctors'] });
    },
  });
}

export function useUpdateDoctor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: Partial<Doctor> & { id: string; specialties?: string[] }) => {
      const res = await api.patch(`/doctors/${id}`, data);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctors'] });
    },
  });
}

export function useToggleDoctorActive() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await api.patch(`/doctors/${id}/toggle-active`, {});
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctors'] });
    },
  });
}

export function useDeleteDoctor() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await api.delete(`/doctors/${id}`);
      return res.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['doctors'] });
    },
  });
}
