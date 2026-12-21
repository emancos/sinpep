import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockGet, mockPost, mockPut, mockPatch, mockDelete } = vi.hoisted(() => ({
  mockGet: vi.fn(),
  mockPost: vi.fn(),
  mockPut: vi.fn(),
  mockPatch: vi.fn(),
  mockDelete: vi.fn(),
}));

vi.mock('../api', () => ({
  default: {
    get: mockGet,
    post: mockPost,
    put: mockPut,
    patch: mockPatch,
    delete: mockDelete,
  },
}));

import { formatOciStatus, ociService } from '../oci';
import { regulationService } from '../regulation';
import { autoSchedulingService } from '../autoScheduling';

describe('ociService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockResolvedValue({ data: {} });
    mockPost.mockResolvedValue({ data: {} });
    mockPatch.mockResolvedValue({ data: {} });
    mockDelete.mockResolvedValue({ data: {} });
  });

  it('formatOciStatus formats known, unknown, and empty statuses', () => {
    expect(formatOciStatus('SOLICITADA')).toBe('Solicitada');
    expect(formatOciStatus('PRONTA_FATURAMENTO')).toBe('Pronta p/ Faturamento');
    expect(formatOciStatus('CUSTOM_STATUS_TEST')).toBe('CUSTOM STATUS TEST');
    expect(formatOciStatus(null)).toBe('—');
    expect(formatOciStatus(undefined)).toBe('—');
  });

  it('calls all OCI definition, episode, kanban, slot, indicator, PAR, APAC, and attachment endpoints', async () => {
    await ociService.listDefinitions({ specialtyArea: 'CARDIOLOGIA' });
    expect(mockGet).toHaveBeenCalledWith('/oci/definitions', { params: { specialtyArea: 'CARDIOLOGIA' } });

    await ociService.updateDefinitionScope('def1', { defaultExecutionScope: 'MUNICIPAL', isActive: true });
    expect(mockPatch).toHaveBeenCalledWith('/oci/definitions/def1/scope', {
      defaultExecutionScope: 'MUNICIPAL',
      isActive: true,
    });

    await ociService.listEpisodes({ status: 'AUTORIZADA' });
    await ociService.getActiveForPatient('pat1');
    await ociService.getEpisodeById('ep1');
    await ociService.createEpisode({
      patientId: 'pat1',
      ociDefinitionId: 'def1',
      cid10Primary: 'I10',
      clinicalHypothesis: 'HAS',
      clinicalJustification: 'Avaliação',
    });
    await ociService.authorizeEpisode('ep1', { apacNumber: '1234567890123' });
    await ociService.updateEpisodeItem('ep1', 'it1', { status: 'REALIZADO', resultSummary: 'Normal' });
    await ociService.concludeEpisode('ep1', {
      outcomeType: 'ALTA_APS',
      counterReferralOrientations: 'Manter acompanhamento',
    });
    await ociService.getKanbanBoard({ slaSemaphore: 'VERMELHO' });
    await ociService.listAvailableSlots({ specialtyArea: 'CARDIOLOGIA' });
    await ociService.scheduleEpisodeItem('ep1', 'it1', { scheduleSlotId: 'sl1' });
    await ociService.recordItemAbsence('ep1', 'it1', { reason: 'Não compareceu' });
    await ociService.transitionEpisodeStatus('ep1', 'EM_EXECUCAO');
    await ociService.billEpisodeApac('ep1', { billingCompetency: '2026-04' });
    await ociService.getPmaeIndicators({ competency: '2026-04' });
    await ociService.listParTargets('2026-04');
    await ociService.upsertParTarget({
      ociDefinitionId: 'def1',
      competency: '2026-04',
      plannedQuantity: 10,
      offeredSlots: 12,
    });
    await ociService.updateEpisode('ep1', { sisregKey: 'KEY-1' });
    await ociService.assignEpisodeApacNumber('ep1', '9999999999999');
    await ociService.assignEpisodeApacNumber('ep1');
    await ociService.addEpisodeAuthorization('ep1', { apacNumber: '111', isPrimary: true });
    await ociService.deleteEpisodeAuthorization('ep1', 'auth1');

    const file = new File(['pdf'], 'laudo.pdf', { type: 'application/pdf' });
    await ociService.uploadEpisodeAttachment('ep1', file, 'LAUDO_EXAME', '  Laudo ECG  ');
    await ociService.uploadEpisodeAttachment('ep1', file);
    await ociService.fetchEpisodeAttachmentBlob('ep1', 'att1');
    await ociService.deleteEpisodeAttachment('ep1', 'att1');
    await ociService.listApacNumbers({ status: 'DISPONIVEL', limit: 20 });
    await ociService.deleteEpisode('ep1');

    const txtFile = new File(['1234567890123'], 'apac.txt', { type: 'text/plain' });
    await ociService.importApacRangeTxt(txtFile);

    expect(mockPatch).toHaveBeenCalledWith('/oci/episodes/ep1/apac-number', { apacNumber: '9999999999999' });
    expect(mockPatch).toHaveBeenCalledWith('/oci/episodes/ep1/apac-number', {});
    expect(mockGet).toHaveBeenCalledWith('/oci/episodes/ep1/attachments/att1/file', { responseType: 'blob' });
    expect(mockPost).toHaveBeenCalledWith(
      '/oci/apac-numbers/import',
      expect.any(FormData),
      { headers: { 'Content-Type': 'multipart/form-data' } },
    );
  });
});

describe('regulationService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockResolvedValue({ data: {} });
    mockPost.mockResolvedValue({ data: {} });
    mockPatch.mockResolvedValue({ data: {} });
  });

  it('calls all solicitor, inbox, evaluation, scheduling, token validation, and quota endpoints', async () => {
    const fd = new FormData();
    await regulationService.createRequest(fd);
    expect(mockPost).toHaveBeenCalledWith('/regulation/requests', fd, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });

    await regulationService.getMyCenterRequests({ status: 'PENDENTE_REGULACAO' });
    await regulationService.getRequestById('req1');
    await regulationService.resubmitReturnedRequest('req1', fd);
    await regulationService.cancelBySolicitor('req1', 'Desistência');
    await regulationService.getMyScope('hc1');
    await regulationService.getMyScope();
    await regulationService.getInbox({ page: 1, limit: 20 });
    await regulationService.evaluateRequest('req1', 'AUTORIZAR', 'OK', 'PRIORITARIO');
    await regulationService.changeProcedure('req1', { newProcedureId: 'proc2', justification: 'Ajuste' });
    await regulationService.scheduleRequest('req1', {
      executingHealthCenterId: 'hc2',
      targetDate: '2026-05-10',
      justification: 'Agendado',
    });
    await regulationService.cancelSchedule('req1', { justification: 'Falta médico', returnToQueue: true });
    await regulationService.validateConfirmationToken('ABC123', 'hc2');
    await regulationService.getQuotas({ executingHealthCenterId: 'hc2' });
    await regulationService.createQuota({ executingHealthCenterId: 'hc2', totalSlots: 10 });

    expect(mockGet).toHaveBeenCalledWith('/regulation/my-scope', { params: { activeHealthCenterId: 'hc1' } });
    expect(mockGet).toHaveBeenCalledWith('/regulation/my-scope', { params: undefined });
    expect(mockPost).toHaveBeenCalledWith('/regulation/validate-token', {
      token: 'ABC123',
      executingHealthCenterId: 'hc2',
    });
  });
});

describe('autoSchedulingService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockResolvedValue({ data: {} });
    mockPost.mockResolvedValue({ data: {} });
    mockPut.mockResolvedValue({ data: {} });
    mockDelete.mockResolvedValue({ data: {} });
  });

  it('calls all waiting list, rules, simulate, execute, and runs endpoints', async () => {
    await autoSchedulingService.getWaitingList({ page: 1, limit: 10 });
    await autoSchedulingService.getRules();
    await autoSchedulingService.createRule({ ruleName: 'Regra 1' });
    await autoSchedulingService.updateRule('rule1', { isActive: false });
    await autoSchedulingService.deleteRule('rule1');
    await autoSchedulingService.simulate({ procedureId: 'proc1' });
    await autoSchedulingService.execute({
      mode: 'EFETIVO_MANUAL',
      matches: [{ regulationRequestId: 'r1', scheduleSlotId: 's1', calculatedScore: 80 }],
    });
    await autoSchedulingService.getRuns();

    expect(mockGet).toHaveBeenCalledWith('/regulation/waiting-list', { params: { page: 1, limit: 10 } });
    expect(mockPost).toHaveBeenCalledWith('/regulation/auto-scheduling/rules', { ruleName: 'Regra 1' });
    expect(mockPut).toHaveBeenCalledWith('/regulation/auto-scheduling/rules/rule1', { isActive: false });
    expect(mockDelete).toHaveBeenCalledWith('/regulation/auto-scheduling/rules/rule1');
    expect(mockPost).toHaveBeenCalledWith('/regulation/auto-scheduling/simulate', { procedureId: 'proc1' });
    expect(mockGet).toHaveBeenCalledWith('/regulation/auto-scheduling/runs');
  });
});
