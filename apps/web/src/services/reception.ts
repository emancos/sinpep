import api from './api';
import { queryEsusOpenSearch } from './esusClient';

const authHeaders = (token?: string) =>
  token ? { Authorization: `Bearer ${token}` } : undefined;

async function fetchEsusDailyHitsFromBrowser(date: string, cnes: string): Promise<any[]> {
  const normalizedCnes = (cnes || '').replace(/\D/g, '');
  if (!date || !normalizedCnes) return [];

  try {
    const data = await queryEsusOpenSearch<{ hits?: { hits?: any[] } }>(
      {
        size: 500,
        sort: [{ 'hrMarcacao.keyword': { order: 'asc' } }],
        query: {
          bool: {
            must: [
              { term: { coCnesEstabelecimentoExecutante: normalizedCnes } },
              {
                range: {
                  dtMarcacao: {
                    gte: date,
                    lte: date,
                    format: 'yyyy-MM-dd',
                  },
                },
              },
            ],
          },
        },
      },
      'reception',
      { timeout: 8000 },
    );
    return Array.isArray(data?.hits?.hits) ? data.hits.hits : [];
  } catch (err) {
    console.warn('[Reception] Aviso ao consultar e-SUS diretamente pelo navegador:', err);
    return [];
  }
}

export interface SinpepScheduleSummary {
  scheduleId: string;
  doctorName: string;
  startTime: string;
  endTime: string;
  scheduleType: string;
}

export interface SpecialtyScheduleMeta {
  sources: Array<'ESUS' | 'SINPEP'>;
  esusCount: number;
  sinpepBookedCount: number;
  sinpepAvailableSlots: number;
  sinpepTotalSlots: number;
  sinpepSchedules: SinpepScheduleSummary[];
}

export interface ReceptionScheduleWithMeta {
  specialties: Record<string, any[]>;
  meta: {
    executingUnit: { name: string; cnes: string } | null;
    specialtyMeta: Record<string, SpecialtyScheduleMeta>;
  };
}

export const getReceptionSchedule = async (date: string, cnes: string, token?: string) => {
  const esusHits = await fetchEsusDailyHitsFromBrowser(date, cnes);
  const response = await api.post(
    '/reception/schedule',
    { date, cnes, includeMeta: false, esusHits },
    { headers: authHeaders(token) },
  );
  return response.data;
};

export const getReceptionScheduleWithMeta = async (
  date: string,
  cnes: string,
  token?: string
): Promise<ReceptionScheduleWithMeta> => {
  const esusHits = await fetchEsusDailyHitsFromBrowser(date, cnes);
  const response = await api.post(
    '/reception/schedule',
    { date, cnes, includeMeta: true, esusHits },
    { headers: authHeaders(token) },
  );
  const data = response.data;
  if (data && typeof data === 'object' && 'specialties' in data && 'meta' in data) {
    return data as ReceptionScheduleWithMeta;
  }
  return {
    specialties: (data || {}) as Record<string, any[]>,
    meta: {
      executingUnit: null,
      specialtyMeta: {},
    },
  };
};

export const enqueuePatient = async (
  patientId: string,
  specialtyName: string,
  date: string,
  esusSolicitacaoId: string,
  esusData: any,
  token?: string,
  priority: 'PRIORITARIO' | 'CONVENCIONAL' = 'CONVENCIONAL',
  authorizationKey?: string,
) => {
  const response = await api.post(
    '/reception/enqueue',
    { patientId, specialtyName, date, esusSolicitacaoId, esusData, priority, authorizationKey },
    { headers: authHeaders(token) },
  );
  return response.data;
};

export const createPatientFromEsus = async (payload: any, token?: string) => {
  const response = await api.post('/reception/patient-from-esus', payload, {
    headers: authHeaders(token),
  });
  return response.data;
};

export const getQueueSettings = async (token?: string) => {
  const response = await api.get<{ rule: 'PRIORITY_FIRST' | 'INTERLEAVED' }>('/reception/queue-settings', {
    headers: authHeaders(token),
  });
  return response.data;
};

export const updateQueueSettings = async (rule: 'PRIORITY_FIRST' | 'INTERLEAVED', token?: string) => {
  const response = await api.post('/reception/queue-settings', { rule }, {
    headers: authHeaders(token),
  });
  return response.data;
};

export const updateQueuePriority = async (
  queueId: string,
  priority: 'PRIORITARIO' | 'CONVENCIONAL',
  token?: string
) => {
  const response = await api.patch('/reception/queue-priority', { queueId, priority }, {
    headers: authHeaders(token),
  });
  return response.data;
};
