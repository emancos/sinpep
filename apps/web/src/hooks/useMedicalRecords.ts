import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import api from '../services/api';
import { useAuthStore } from '../store/useAuthStore';

export interface MedicalRecordAttachment {
  id: string;
  fileName: string;
  fileType: string;
  fileUrl: string;
  fileSize: number;
}

export interface MedicalRecord {
  id: string;
  patientId: string;
  doctorId: string;
  recordDate: string;
  observation: string;
  cid10?: string;
  cid10Secondary?: string;
  cid10AssociatedCauses?: string;
  returnRequestedValue?: number;
  returnRequestedUnit?: string;
  returnPriority?: 'ELETIVO' | 'PRIORITARIO' | 'URGENCIA' | null;
  isActive?: boolean;
  medications: any[];
  medicationsJustification?: string;
  requestedExams: any[];
  examsJustification?: string;
  executingUnitName?: string;
  executingUnitCnes?: string;
  attachments: MedicalRecordAttachment[];
  doctor: {
    id: string;
    name: string;
    avatar?: string;
    doctors?: {
      crm: string;
      crmState: string;
      cns?: string;
      doctorSpecialties?: {
        specialty: {
          name: string;
        }
      }[];
    }[];
  };
}

export const useMedicalRecords = (patientId: string, options?: { enabled?: boolean }) => {
  const token = useAuthStore((state) => state.token);

  return useQuery<{ data: MedicalRecord[], total: number }>({
    queryKey: ['medical-records', patientId],
    queryFn: async () => {
      const response = await api.get(`/patients/${patientId}/medical-records`);
      return response.data;
    },
    enabled: !!token && !!patientId && (options?.enabled !== false),
  });
};

export const useCreateMedicalRecord = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ patientId, formData }: { patientId: string, formData: FormData }) => {
      const response = await api.post(`/patients/${patientId}/medical-records`, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });
      return response.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['medical-records', variables.patientId] });
      queryClient.invalidateQueries({ queryKey: ['medical-records', 'recent'] });
      queryClient.invalidateQueries({ queryKey: ['reception-schedule'] });
    },
  });
};

export interface RecentMedicalRecordItem {
  id: string;
  patientId: string;
  doctorId: string;
  recordDate: string;
  observation?: string;
  cid10?: string;
  cid10Secondary?: string;
  cid10AssociatedCauses?: string;
  createdAt: string;
  patient: {
    id: string;
    name: string;
    cpf: string;
    healthCenter?: {
      id: string;
      name: string;
    };
  };
  doctor: {
    id: string;
    name: string;
    avatar?: string;
    doctors?: {
      crm: string;
      crmState: string;
      doctorSpecialties?: {
        specialty: {
          name: string;
        };
      }[];
    }[];
  };
}

export interface RecentMedicalRecordsResponse {
  isDoctor: boolean;
  specialties: string[];
  total: number;
  data: RecentMedicalRecordItem[];
}

export const useRecentMedicalRecords = () => {
  const token = useAuthStore((state) => state.token);

  return useQuery<RecentMedicalRecordsResponse>({
    queryKey: ['medical-records', 'recent'],
    queryFn: async () => {
      const response = await api.get('/medical-records/recent');
      return response.data;
    },
    enabled: !!token,
  });
};

