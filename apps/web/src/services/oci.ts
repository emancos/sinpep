import api from './api';

export type OciSpecialtyArea =
  | 'CARDIOLOGIA'
  | 'ORTOPEDIA'
  | 'ONCOLOGIA'
  | 'OFTALMOLOGIA'
  | 'OTORRINOLARINGOLOGIA'
  | 'GINECOLOGIA';

export type OciExecutionScope = 'MUNICIPAL' | 'REGIONAL_EXTERNA';

export interface OciDefinitionProcedure {
  id: string;
  ociDefinitionId: string;
  sigtapCode: string;
  name: string;
  category: 'CONSULTA' | 'EXAME' | 'RETORNO' | 'TELECONSULTA';
  isMandatory: boolean;
  maxQuantity: number;
  sortOrder: number;
}

export interface OciDefinition {
  id: string;
  sigtapCode: string;
  formattedCode: string;
  name: string;
  specialtyArea: OciSpecialtyArea;
  defaultExecutionScope: OciExecutionScope;
  slaDays: number;
  apacValidityCompetencies: number;
  minAge: number;
  maxAge: number;
  genderAllowed: 'AMBOS' | 'F' | 'M';
  allowedRequestingCbos: string[];
  parentOciCodes: string[];
  sigtapValue: string;
  clinicalCriteria: string[];
  attentionNotes: string[];
  attachNotes: string;
  isActive: boolean;
  procedures: OciDefinitionProcedure[];
}

export interface OciEpisodeItem {
  id: string;
  episodeId: string;
  definitionProcedureId: string | null;
  sigtapCode: string;
  procedureName: string;
  category: string;
  isMandatory: boolean;
  quantity: number;
  status: 'PENDENTE' | 'AGENDADO' | 'REALIZADO' | 'NAO_APLICAVEL' | 'FALTA';
  medicalRecordId: string | null;
  performedAt: string | null;
  resultSummary: string | null;
  excludeFromBpa: boolean;
}

export interface OciEpisode {
  id: string;
  protocolNumber: string;
  patientId: string;
  ociDefinitionId: string;
  parentEpisodeId: string | null;
  regulationRequestId: string | null;
  executionScope: OciExecutionScope;
  requestingHealthCenterId: string;
  executingHealthCenterId: string | null;
  externalExecutingUnitName: string | null;
  externalExecutingUnitCnes: string | null;
  sisregKey: string | null;
  status: string;
  cid10Primary: string;
  cid10Secondary: string | null;
  cid10Associated: string | null;
  clinicalHypothesis: string;
  clinicalJustification: string;
  conservativeTreatmentNotes: string | null;
  requestedByUserId: string;
  authorizedByUserId: string | null;
  authorizedAt: string | null;
  apacNumber: string | null;
  apacStartCompetency: string | null;
  apacEndCompetency: string | null;
  slaDeadlineDate: string;
  firstConsultationDate: string | null;
  returnConsultationDate: string | null;
  outcomeType: string | null;
  outcomeDetails: string | null;
  counterReferralOrientations: string | null;
  concludedAt: string | null;
  createdAt: string;
  definition: OciDefinition | null;
  siblingDefinitions?: OciDefinition[];
  patient: {
    id: string;
    name: string;
    cpf: string | null;
    cns: string | null;
    birthDate: string;
    gender: string;
    address?: string | null;
    phone?: string | null;
  } | null;
  requestingHealthCenter: {
    id: string;
    name: string;
    cnes: string;
    noMunicipio?: string | null;
    sgUf?: string | null;
    coMunicipioIbge?: string | null;
    coCep?: string | null;
  } | null;
  executingHealthCenter: {
    id: string;
    name: string;
    cnes: string;
  } | null;
  requestedByUser?: { id: string; name: string; email: string } | null;
  authorizedByUser?: { id: string; name: string; email: string } | null;
  concludedByUser?: { id: string; name: string; email: string } | null;
  items?: OciEpisodeItem[];
  mandatoryProgress?: { done: number; total: number };
  sla: {
    daysElapsed: number;
    daysRemaining: number;
    semaphore: 'VERDE' | 'AMARELO' | 'VERMELHO';
  };
  apacAudit?: {
    hasValidCpf: boolean;
    allMandatoryDone: boolean;
    mandatoryPendingCount: number;
    hasApacNumber: boolean;
    hasValidityCompetencies: boolean;
    readyForBilling: boolean;
  };
}

export const ociService = {
  async listDefinitions(params?: {
    specialtyArea?: string;
    scope?: string;
    search?: string;
    includeInactive?: boolean;
  }): Promise<OciDefinition[]> {
    const { data } = await api.get('/oci/definitions', { params });
    return data;
  },

  async updateDefinitionScope(
    id: string,
    payload: { defaultExecutionScope: OciExecutionScope; isActive?: boolean },
  ): Promise<OciDefinition> {
    const { data } = await api.patch(`/oci/definitions/${id}/scope`, payload);
    return data;
  },

  async listEpisodes(params?: {
    status?: string;
    executionScope?: string;
    specialtyArea?: string;
    patientId?: string;
    search?: string;
  }): Promise<{
    items: OciEpisode[];
    summary: {
      total: number;
      municipal: number;
      regional: number;
      active: number;
      slaCritical: number;
      readyForApac: number;
    };
  }> {
    const { data } = await api.get('/oci/episodes', { params });
    return data;
  },

  async getActiveForPatient(patientId: string): Promise<OciEpisode[]> {
    const { data } = await api.get(`/oci/episodes/patient/${patientId}/active`);
    return data;
  },

  async getEpisodeById(id: string): Promise<OciEpisode> {
    const { data } = await api.get(`/oci/episodes/${id}`);
    return data;
  },

  async createEpisode(payload: {
    patientId: string;
    ociDefinitionId: string;
    requestingHealthCenterId?: string;
    executingHealthCenterId?: string;
    executionScope?: OciExecutionScope;
    externalExecutingUnitName?: string;
    externalExecutingUnitCnes?: string;
    sisregKey?: string;
    cid10Primary: string;
    cid10Secondary?: string;
    cid10Associated?: string;
    clinicalHypothesis: string;
    clinicalJustification: string;
    conservativeTreatmentNotes?: string;
    parentEpisodeId?: string;
  }): Promise<OciEpisode> {
    const { data } = await api.post('/oci/episodes', payload);
    return data;
  },

  async authorizeEpisode(
    id: string,
    payload: {
      apacNumber?: string;
      sisregKey?: string;
      executingHealthCenterId?: string;
      externalExecutingUnitName?: string;
      externalExecutingUnitCnes?: string;
      startCompetency?: string;
    },
  ): Promise<OciEpisode> {
    const { data } = await api.patch(`/oci/episodes/${id}/authorize`, payload);
    return data;
  },

  async updateEpisodeItem(
    episodeId: string,
    itemId: string,
    payload: {
      status: 'PENDENTE' | 'AGENDADO' | 'REALIZADO' | 'NAO_APLICAVEL' | 'FALTA';
      performedAt?: string;
      resultSummary?: string;
      quantity?: number;
    },
  ): Promise<OciEpisode> {
    const { data } = await api.patch(`/oci/episodes/${episodeId}/items/${itemId}`, payload);
    return data;
  },

  async concludeEpisode(
    id: string,
    payload: {
      outcomeType:
        | 'ALTA_APS'
        | 'PROGRESSAO_OCI'
        | 'CIRURGICO'
        | 'PARAIBA_CONTRA_CANCER'
        | 'AMBULATORIO_ESPECIALIZADO'
        | 'OUTRO';
      outcomeDetails?: string;
      cid10Primary?: string;
      counterReferralOrientations: string;
      returnConsultationDate?: string;
      nextOciDefinitionId?: string;
      forceWithoutMandatory?: boolean;
    },
  ): Promise<OciEpisode & { nextEpisode?: OciEpisode | null }> {
    const { data } = await api.patch(`/oci/episodes/${id}/conclude`, payload);
    return data;
  },
};
