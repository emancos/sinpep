import api from './api';

export type OciSpecialtyArea =
  | 'CARDIOLOGIA'
  | 'ORTOPEDIA'
  | 'ONCOLOGIA'
  | 'OFTALMOLOGIA'
  | 'OTORRINOLARINGOLOGIA'
  | 'GINECOLOGIA';

export type OciExecutionScope = 'MUNICIPAL' | 'REGIONAL_EXTERNA';

export const OCI_STATUS_LABELS: Record<string, string> = {
  SOLICITADA: 'Solicitada',
  DEVOLVIDA: 'Devolvida',
  AUTORIZADA: 'Autorizada',
  EM_EXECUCAO: 'Em Execução',
  AGUARDANDO_EXAMES: 'Aguardando Exames',
  AGUARDANDO_RETORNO: 'Aguardando Retorno',
  CONCLUIDA: 'Concluída',
  PRONTA_FATURAMENTO: 'Pronta p/ Faturamento',
  FATURADA: 'Faturada',
  CANCELADA: 'Cancelada',
  EXPIRADA: 'Expirada',
  NEGADA: 'Negada',
};

export function formatOciStatus(status?: string | null): string {
  if (!status) return '—';
  return OCI_STATUS_LABELS[status] || status.replace(/_/g, ' ');
}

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
  scheduleSlotId?: string | null;
  scheduledDate?: string | null;
  scheduledTime?: string | null;
  executingUnitName?: string | null;
  preparationNotes?: string | null;
  absenceCount?: number;
  lastAbsenceReason?: string | null;
  medicalRecordId: string | null;
  performedAt: string | null;
  resultSummary: string | null;
  excludeFromBpa: boolean;
}

export interface OciAvailableSlot {
  id: string;
  scheduleId: string;
  date: string;
  time: string;
  slotType: string;
  executingHealthCenterId: string;
  executingUnitName: string;
  doctorName: string;
  procedureName: string;
  procedureCode: string | null;
}

export interface OciKanbanColumn {
  key: string;
  title: string;
  count: number;
  items: OciEpisode[];
}

export interface OciParTargetRow {
  ociDefinitionId: string;
  sigtapCode: string;
  formattedCode: string;
  name: string;
  specialtyArea: string;
  defaultExecutionScope: OciExecutionScope;
  sigtapValue: string;
  targetId: string | null;
  competency: string;
  plannedQuantity: number;
  offeredSlots: number;
  plannedBudget: string;
  notes: string | null;
}

export interface OciIndicatorMetric {
  code: string;
  title: string;
  value: number;
  targetText: string;
  isWithinTarget: boolean;
  numerator: number;
  denominator: number;
  periodicity: string;
}

export interface OciIndicatorsResponse {
  competency: string;
  indicators: {
    schedulingRate: OciIndicatorMetric;
    absenteeismRate: OciIndicatorMetric;
    overloadRate: OciIndicatorMetric;
    parAchievementRate: OciIndicatorMetric;
  };
  leadTime: {
    overallAvgDays: number;
    oncologyAvgDays: number;
    otherSpecialtiesAvgDays: number;
    withinSlaRate: number;
    concludedCount: number;
  };
  scopeBreakdown: {
    municipal: number;
    regional: number;
    total: number;
  };
  outcomes: Record<string, number>;
  byOci: Array<{
    ociDefinitionId: string;
    formattedCode: string;
    name: string;
    specialtyArea: string;
    executionScope: OciExecutionScope;
    slaDays: number;
    requested: number;
    scheduled: number;
    absences: number;
    completed: number;
    plannedQuantity: number;
    offeredSlots: number;
    parAchievementPct: number;
    avgLeadTimeDays: number;
  }>;
}

export type OciAttachmentCategory =
  | 'LAUDO_EXAME'
  | 'SOLICITACAO'
  | 'APAC_ASSINADA'
  | 'CONTRARREFERENCIA'
  | 'DOCUMENTO_PACIENTE'
  | 'OUTRO';

export interface OciAttachment {
  id: string;
  episodeId: string;
  fileName: string;
  storageKey: string;
  mimeType: string;
  fileSize: number;
  category: OciAttachmentCategory | string;
  description: string | null;
  uploadedByUserId: string | null;
  uploadedByUser?: { id: string; name: string; email: string } | null;
  createdAt: string;
}

export interface OciAuthorization {
  id: string;
  episodeId: string;
  episodeItemId: string | null;
  procedureLabel: string | null;
  apacNumber: string | null;
  sisregKey: string | null;
  executingUnitName: string | null;
  executingUnitCnes: string | null;
  startCompetency: string | null;
  endCompetency: string | null;
  notes: string | null;
  isPrimary: boolean;
  createdByUserId: string | null;
  createdByUser?: { id: string; name: string; email: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface OciApacBatch {
  id: string;
  unitName: string | null;
  officeNumber: string | null;
  sequenceName: string | null;
  rangeStart: string | null;
  rangeEnd: string | null;
  totalCount: number;
  sourceFilename: string | null;
  createdAt: string;
}

export interface OciApacNumberItem {
  id: string;
  batchId: string;
  apacNumber: string;
  numericSequence: string;
  status: 'DISPONIVEL' | 'EM_USO' | 'CANCELADA' | string;
  episodeId: string | null;
  assignedAt: string | null;
  episode?: {
    id: string;
    protocolNumber: string;
    status: string;
    patientName: string | null;
  } | null;
}

export interface OciApacNumbersResponse {
  summary: {
    total: number;
    available: number;
    inUse: number;
    cancelled: number;
    batchesCount: number;
  };
  batches: OciApacBatch[];
  items: OciApacNumberItem[];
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
  billedAt?: string | null;
  billingCompetency?: string | null;
  billingNotes?: string | null;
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
  attachments?: OciAttachment[];
  authorizations?: OciAuthorization[];
  isLocked?: boolean;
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

  async getKanbanBoard(params?: {
    executionScope?: string;
    specialtyArea?: string;
    slaSemaphore?: 'VERDE' | 'AMARELO' | 'VERMELHO';
    search?: string;
  }): Promise<{
    columns: OciKanbanColumn[];
    summary: {
      total: number;
      municipal: number;
      regional: number;
      active: number;
      slaCritical: number;
      readyForApac: number;
    };
  }> {
    const { data } = await api.get('/oci/kanban', { params });
    return data;
  },

  async listAvailableSlots(params?: {
    dateFrom?: string;
    dateTo?: string;
    executingHealthCenterId?: string;
    search?: string;
    specialtyArea?: string;
    procedureCode?: string;
    procedureName?: string;
    category?: string;
    showAll?: boolean;
  }): Promise<OciAvailableSlot[]> {
    const { data } = await api.get('/oci/available-slots', { params });
    return data;
  },

  async scheduleEpisodeItem(
    episodeId: string,
    itemId: string,
    payload: {
      scheduleSlotId?: string;
      scheduledDate?: string;
      scheduledTime?: string;
      executingUnitName?: string;
      preparationNotes?: string;
    },
  ): Promise<OciEpisode> {
    const { data } = await api.patch(`/oci/episodes/${episodeId}/items/${itemId}/schedule`, payload);
    return data;
  },

  async recordItemAbsence(
    episodeId: string,
    itemId: string,
    payload: { reason?: string },
  ): Promise<OciEpisode> {
    const { data } = await api.patch(`/oci/episodes/${episodeId}/items/${itemId}/absence`, payload);
    return data;
  },

  async transitionEpisodeStatus(id: string, status: string): Promise<OciEpisode> {
    const { data } = await api.patch(`/oci/episodes/${id}/transition`, { status });
    return data;
  },

  async billEpisodeApac(
    id: string,
    payload: { billingCompetency?: string; billingNotes?: string },
  ): Promise<OciEpisode> {
    const { data } = await api.patch(`/oci/episodes/${id}/bill`, payload);
    return data;
  },

  async getPmaeIndicators(params?: {
    competency?: string;
    executionScope?: string;
    specialtyArea?: string;
  }): Promise<OciIndicatorsResponse> {
    const { data } = await api.get('/oci/indicators', { params });
    return data;
  },

  async listParTargets(competency?: string): Promise<{
    competency: string;
    items: OciParTargetRow[];
  }> {
    const { data } = await api.get('/oci/par-targets', { params: { competency } });
    return data;
  },

  async upsertParTarget(payload: {
    ociDefinitionId: string;
    competency: string;
    plannedQuantity: number;
    offeredSlots: number;
    plannedBudget?: string;
    notes?: string;
  }): Promise<any> {
    const { data } = await api.post('/oci/par-targets', payload);
    return data;
  },

  async listFlowDocs(): Promise<
    Array<{
      slug: string;
      title: string;
      category: string;
      summary: string;
      slideCount: number;
    }>
  > {
    const { data } = await api.get('/oci/docs');
    return data;
  },

  async getFlowDocHtml(slug: string): Promise<string> {
    const { data } = await api.get(`/oci/docs/${encodeURIComponent(slug)}`, {
      responseType: 'text',
    });
    return data;
  },

  async getPresentationHtml(): Promise<string> {
    return this.getFlowDocHtml('fluxo-oci');
  },

  async updateEpisode(
    id: string,
    payload: {
      requestingHealthCenterId?: string;
      executingHealthCenterId?: string;
      executionScope?: OciExecutionScope;
      externalExecutingUnitName?: string;
      externalExecutingUnitCnes?: string;
      sisregKey?: string;
      cid10Primary?: string;
      cid10Secondary?: string;
      cid10Associated?: string;
      clinicalHypothesis?: string;
      clinicalJustification?: string;
      conservativeTreatmentNotes?: string;
      apacNumber?: string;
    },
  ): Promise<OciEpisode> {
    const { data } = await api.patch(`/oci/episodes/${id}`, payload);
    return data;
  },

  async assignEpisodeApacNumber(id: string, apacNumber?: string): Promise<OciEpisode> {
    const { data } = await api.patch(`/oci/episodes/${id}/apac-number`, {
      ...(apacNumber !== undefined ? { apacNumber } : {}),
    });
    return data;
  },

  async addEpisodeAuthorization(
    id: string,
    payload: {
      episodeItemId?: string;
      procedureLabel?: string;
      apacNumber?: string;
      sisregKey?: string;
      executingUnitName?: string;
      executingUnitCnes?: string;
      startCompetency?: string;
      notes?: string;
      isPrimary?: boolean;
    },
  ): Promise<OciEpisode> {
    const { data } = await api.post(`/oci/episodes/${id}/authorizations`, payload);
    return data;
  },

  async deleteEpisodeAuthorization(id: string, authId: string): Promise<OciEpisode> {
    const { data } = await api.delete(`/oci/episodes/${id}/authorizations/${authId}`);
    return data;
  },

  async uploadEpisodeAttachment(
    id: string,
    file: File,
    category: OciAttachmentCategory = 'OUTRO',
    description?: string,
  ): Promise<OciAttachment> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('category', category);
    if (description?.trim()) {
      formData.append('description', description.trim());
    }
    const { data } = await api.post(`/oci/episodes/${id}/attachments`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  async fetchEpisodeAttachmentBlob(id: string, attachmentId: string): Promise<Blob> {
    const { data } = await api.get(`/oci/episodes/${id}/attachments/${attachmentId}/file`, {
      responseType: 'blob',
    });
    return data;
  },

  async deleteEpisodeAttachment(id: string, attachmentId: string): Promise<{ deleted: boolean }> {
    const { data } = await api.delete(`/oci/episodes/${id}/attachments/${attachmentId}`);
    return data;
  },

  async listApacNumbers(params?: {
    status?: string;
    search?: string;
    limit?: number;
  }): Promise<OciApacNumbersResponse> {
    const { data } = await api.get('/oci/apac-numbers', { params });
    return data;
  },

  async deleteEpisode(id: string): Promise<{
    deleted: boolean;
    id: string;
    protocolNumber: string;
    releasedApacNumber: string | null;
  }> {
    const { data } = await api.delete(`/oci/episodes/${id}`);
    return data;
  },

  async importApacRangeTxt(file: File): Promise<{
    batchId: string;
    unitName: string | null;
    officeNumber: string | null;
    sequenceName: string | null;
    rangeStart: string | null;
    rangeEnd: string | null;
    totalFound: number;
    insertedCount: number;
    skippedCount: number;
  }> {
    const formData = new FormData();
    formData.append('file', file);
    const { data } = await api.post('/oci/apac-numbers/import', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },
};
