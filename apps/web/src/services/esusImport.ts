import api from './api';
import { queryEsusOpenSearch } from './esusClient';

export interface EsusConfigResponse {
  defaultStartDate: string;
  defaultEndDate: string;
  cityCode: string;
  cityName: string;
  configured?: boolean;
}

export interface EsusImportJob {
  id: string;
  startedAt: string;
  finishedAt?: string | null;
  status: 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  dateRangeStart?: string;
  dateRangeEnd?: string;
  totalRecordsFound: number;
  totalRecordsProcessed: number;
  patientsCreated: number;
  patientsUpdated: number;
  patientsDeceasedSkipped: number;
  requestsCreated: number;
  requestsUpdated: number;
  requestsSkippedStatus: number;
  errorMessage?: string | null;
  createdByUserId?: string | null;
  createdByUser?: {
    id: string;
    name: string;
    email: string;
  };
}

export type EsusDateFieldType = 'dtSolicitacao' | 'dtMarcacao' | 'both' | 'all';

export interface EsusPreviewStatusBucket {
  key: string;
  doc_count: number;
}

export interface EsusPreviewResult {
  totalHits: number;
  livingCount: number;
  deceasedCount: number;
  statusBuckets: EsusPreviewStatusBucket[];
  eligibleRequestsCount: number;
  dateFieldUsed: EsusDateFieldType;
}

export interface EsusImportEntitiesSelection {
  patients: boolean;
  doctors: boolean;
  procedures: boolean;
  requests: boolean;
  healthCenters: boolean;
}

export interface ProcessBatchResult {
  processed: number;
  patientsCreated: number;
  patientsUpdated: number;
  patientsDeceasedSkipped: number;
  requestsCreated: number;
  requestsUpdated: number;
  requestsSkippedStatus: number;
  healthCentersCreated?: number;
  proceduresCreated?: number;
  doctorsProcessed?: number;
}

function buildOpenSearchQuery(
  dateField: EsusDateFieldType,
  startDate: string,
  endDate: string,
) {
  if (dateField === 'all') {
    return { match_all: {} };
  }

  if (dateField === 'dtSolicitacao') {
    return {
      range: {
        dtSolicitacao: {
          gte: `${startDate} 00:00:00`,
          lte: `${endDate} 23:59:59`,
          format: 'yyyy-MM-dd HH:mm:ss',
        },
      },
    };
  }

  if (dateField === 'dtMarcacao') {
    return {
      range: {
        dtMarcacao: {
          gte: startDate,
          lte: endDate,
          format: 'yyyy-MM-dd',
        },
      },
    };
  }

  // 'both': Solicitação OU Marcação no período
  return {
    bool: {
      should: [
        {
          range: {
            dtSolicitacao: {
              gte: `${startDate} 00:00:00`,
              lte: `${endDate} 23:59:59`,
              format: 'yyyy-MM-dd HH:mm:ss',
            },
          },
        },
        {
          range: {
            dtMarcacao: {
              gte: startDate,
              lte: endDate,
              format: 'yyyy-MM-dd',
            },
          },
        },
      ],
      minimum_should_match: 1,
    },
  };
}

function buildOpenSearchSort(dateField: EsusDateFieldType): any[] {
  if (dateField === 'dtSolicitacao') {
    return [
      { dtSolicitacao: { order: 'asc' } },
      { coSolicitacao: { order: 'asc' } },
    ];
  }
  if (dateField === 'dtMarcacao') {
    return [
      { dtMarcacao: { order: 'asc' } },
      { coSolicitacao: { order: 'asc' } },
    ];
  }
  return [{ coSolicitacao: { order: 'asc' } }];
}

export const esusImportService = {
  /**
   * Obtém as configurações e credenciais para o e-SUS Regulação da nossa API
   */
  async getConfig(): Promise<EsusConfigResponse> {
    const res = await api.get<EsusConfigResponse>('/regulation/esus-import/config');
    return res.data;
  },

  /**
   * Lista o histórico de jobs de importação
   */
  async getJobs(): Promise<EsusImportJob[]> {
    const res = await api.get<EsusImportJob[]>('/regulation/esus-import/jobs');
    return res.data;
  },

  /**
   * Cria registro de novo job
   */
  async createJob(dto: {
    dateRangeStart: string;
    dateRangeEnd: string;
    totalRecordsFound: number;
  }): Promise<EsusImportJob> {
    const res = await api.post<EsusImportJob>('/regulation/esus-import/jobs', dto);
    return res.data;
  },

  /**
   * Envia um lote de hits obtidos pelo navegador para processamento atômico no backend
   */
  async processBatch(dto: {
    jobId: string;
    hits: Array<{ _id: string; _source: any }>;
    entities?: Partial<EsusImportEntitiesSelection>;
  }): Promise<ProcessBatchResult> {
    const res = await api.post<ProcessBatchResult>('/regulation/esus-import/process-batch', dto);
    return res.data;
  },

  /**
   * Conclui o job
   */
  async completeJob(id: string, summary?: any): Promise<EsusImportJob> {
    const res = await api.post<EsusImportJob>(`/regulation/esus-import/jobs/${id}/complete`, summary || {});
    return res.data;
  },

  /**
   * Registra falha no job
   */
  async failJob(id: string, errorMessage: string): Promise<EsusImportJob> {
    const res = await api.post<EsusImportJob>(`/regulation/esus-import/jobs/${id}/fail`, { errorMessage });
    return res.data;
  },

  /**
   * Executa a consulta ao OpenSearch do e-SUS diretamente do navegador usando
   * credenciais efêmeras em RAM (contornando bloqueios de IP da VPS no DATASUS).
   */
  async queryOpenSearch(body: any): Promise<any> {
    return queryEsusOpenSearch(body, 'import');
  },

  /**
   * Executa a prévia estatística diretamente do navegador
   */
  async fetchPreview(
    _config: EsusConfigResponse,
    startDate: string,
    endDate: string,
    dateField: EsusDateFieldType = 'dtSolicitacao',
  ): Promise<EsusPreviewResult> {
    const dateQuery = buildOpenSearchQuery(dateField, startDate, endDate);

    const query = {
      size: 0,
      track_total_hits: true,
      query: dateQuery,
      aggs: {
        statuses: {
          terms: {
            field: 'noSolicitacaoStatus',
            size: 30,
          },
        },
        living: {
          terms: {
            field: 'pacienteVivo',
            size: 5,
          },
        },
      },
    };

    const res = await this.queryOpenSearch(query);
    const totalHits = typeof res.hits?.total?.value === 'number' ? res.hits.total.value : 0;
    const statusBuckets: EsusPreviewStatusBucket[] = res.aggregations?.statuses?.buckets || [];
    const livingBuckets: Array<{ key: any; doc_count: number }> = res.aggregations?.living?.buckets || [];

    let livingCount = 0;
    let deceasedCount = 0;
    for (const b of livingBuckets) {
      if (b.key === 1 || b.key === 'true' || b.key === true) {
        livingCount += b.doc_count;
      } else {
        deceasedCount += b.doc_count;
      }
    }

    // Calcula requisições elegíveis nos 4 status regulatórios alvo
    const eligibleKeywords = [
      'lista de espera',
      'pendente de agendamento',
      'aguardando autorização',
      'pendente na regulação',
      'devolvida',
      'devolvido',
      'agendamento cancelado',
    ];

    let eligibleRequestsCount = 0;
    for (const b of statusBuckets) {
      const k = (b.key || '').toLowerCase();
      if (eligibleKeywords.some((w) => k.includes(w))) {
        eligibleRequestsCount += b.doc_count;
      }
    }

    return {
      totalHits,
      livingCount: livingCount || totalHits - deceasedCount,
      deceasedCount,
      statusBuckets,
      eligibleRequestsCount,
      dateFieldUsed: dateField,
    };
  },

  /**
   * Busca um lote de registros via search_after
   */
  async fetchBatch(
    _config: EsusConfigResponse,
    startDate: string,
    endDate: string,
    dateField: EsusDateFieldType = 'dtSolicitacao',
    size: number = 2500,
    searchAfter?: any[],
  ): Promise<{ hits: any[]; total: number }> {
    const dateQuery = buildOpenSearchQuery(dateField, startDate, endDate);
    const sort = buildOpenSearchSort(dateField);

    const body: any = {
      size,
      track_total_hits: true,
      sort,
      query: dateQuery,
    };

    if (searchAfter && searchAfter.length > 0) {
      body.search_after = searchAfter;
    }

    const res = await this.queryOpenSearch(body);
    return {
      hits: res.hits?.hits || [],
      total: res.hits?.total?.value || 0,
    };
  },
};
