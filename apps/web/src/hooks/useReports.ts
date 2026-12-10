import { useQuery } from '@tanstack/react-query';
import api from '../services/api';
import { useAuthStore } from '../store/useAuthStore';

export interface ReportItem {
  id: string;
  code: number;
  patientName: string;
  patientCpf: string;
  procedures: string;
  healthCenter: string;
  status: string;
  priority: string;
  createdAt: string;
  updatedAt: string;
  scheduledAt: string | null;
}

export const useGeneralReport = (filters: {
  startDate?: string;
  endDate?: string;
  status?: string;
  healthCenterId?: string;
  regulatoryCenter?: string;
}) => {
  const token = useAuthStore((state) => state.token);

  return useQuery<ReportItem[], Error>({
    queryKey: ['reports-general', filters],
    queryFn: async () => {
      const response = await api.get('/reports/general', { params: filters });
      return response.data;
    },
    enabled: !!token,
  });
};

export interface RegulatoryCenterReportItem {
  regulatoryCenter: string;
  total: number;
  scheduled: number;
  returned: number;
  pending: number;
  canceled: number;
  requests: ReportItem[];
}

export const useRegulatoryCenterReport = (filters: {
  startDate?: string;
  endDate?: string;
  status?: string;
  healthCenterId?: string;
  regulatoryCenter?: string;
}) => {
  const token = useAuthStore((state) => state.token);

  return useQuery<RegulatoryCenterReportItem[], Error>({
    queryKey: ['reports-regulatory-center', filters],
    queryFn: async () => {
      const response = await api.get('/reports/regulatory-center', { params: filters });
      return response.data;
    },
    enabled: !!token,
  });
};
