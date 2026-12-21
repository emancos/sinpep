import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createHookWrapper, setTestAuth } from '../../test/test-utils';
import api from '../../services/api';
import { regulationService } from '../../services/regulation';
import { esusImportService } from '../../services/esusImport';
import { queryEsusOpenSearch } from '../../services/esusClient';
import { toast } from 'sonner';
import {
  useRegulationMyCenter,
  useRegulationMyScope,
  useRegulationInbox,
  useRegulationRequest,
  useCreateRegulationRequest,
  useResubmitRegulationRequest,
  useCancelBySolicitor,
  useEvaluateRegulationRequest,
  useChangeRegulationProcedure,
  useScheduleRegulationRequest,
  useCancelRegulationSchedule,
  useValidateRegulationToken,
  useRegulationQuotas,
  useCreateRegulationQuota,
} from '../useRegulation';
import {
  useScheduleDependencies,
  useSchedules,
  useSchedule,
  useCreateSchedule,
  useUpdateSchedule,
  useToggleScheduleActive,
  useToggleBlockDate,
  useDeleteSchedule,
  useAvailableSlots,
  useBookSlot,
  useCheckScheduleConflicts,
} from '../useSchedules';
import { useEsusConfig, useEsusImportJobs, useRunEsusImport } from '../useEsusImport';

vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../../services/regulation', () => ({
  regulationService: {
    getMyCenterRequests: vi.fn(),
    getMyScope: vi.fn(),
    getInbox: vi.fn(),
    getRequestById: vi.fn(),
    createRequest: vi.fn(),
    resubmitReturnedRequest: vi.fn(),
    cancelBySolicitor: vi.fn(),
    evaluateRequest: vi.fn(),
    changeProcedure: vi.fn(),
    scheduleRequest: vi.fn(),
    cancelSchedule: vi.fn(),
    validateConfirmationToken: vi.fn(),
    getQuotas: vi.fn(),
    createQuota: vi.fn(),
  },
}));

vi.mock('../../services/esusImport', () => ({
  esusImportService: {
    getConfig: vi.fn(),
    getJobs: vi.fn(),
    createJob: vi.fn(),
    fetchBatch: vi.fn(),
    processBatch: vi.fn(),
    completeJob: vi.fn(),
    failJob: vi.fn(),
  },
}));

vi.mock('../../services/esusClient', () => ({
  queryEsusOpenSearch: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
  },
}));

describe('useRegulation hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
  });

  it('fetches regulation queries', async () => {
    vi.mocked(regulationService.getMyCenterRequests).mockResolvedValue([] as any);
    vi.mocked(regulationService.getMyScope).mockResolvedValue({ isMunicipalRegulator: true } as any);
    vi.mocked(regulationService.getInbox).mockResolvedValue({ data: [], total: 0 } as any);
    vi.mocked(regulationService.getRequestById).mockResolvedValue({ id: 'req1' } as any);
    vi.mocked(regulationService.getQuotas).mockResolvedValue([] as any);

    const w = createHookWrapper();
    const q1 = renderHook(() => useRegulationMyCenter({ status: 'AGUARDANDO_AVALIACAO' as any }), { wrapper: w });
    const q2 = renderHook(() => useRegulationMyScope('hc1'), { wrapper: w });
    const q3 = renderHook(() => useRegulationInbox({ page: 1 }), { wrapper: w });
    const q4 = renderHook(() => useRegulationRequest('req1'), { wrapper: w });
    const q5 = renderHook(() => useRegulationQuotas({ executingHealthCenterId: 'hc1' }), { wrapper: w });

    await waitFor(() => expect(q1.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(q2.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(q3.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(q4.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(q5.result.current.isSuccess).toBe(true));
  });

  it('executes all regulation mutations (success and error branches)', async () => {
    vi.mocked(regulationService.createRequest)
      .mockResolvedValueOnce({ id: 'r1' } as any)
      .mockRejectedValueOnce(new Error('e'));
    vi.mocked(regulationService.resubmitReturnedRequest)
      .mockResolvedValueOnce({ id: 'r1' } as any)
      .mockRejectedValueOnce(new Error('e'));
    vi.mocked(regulationService.cancelBySolicitor)
      .mockResolvedValueOnce({ id: 'r1' } as any)
      .mockRejectedValueOnce(new Error('e'));
    vi.mocked(regulationService.evaluateRequest)
      .mockResolvedValueOnce({ id: 'r1' } as any)
      .mockRejectedValueOnce(new Error('e'));
    vi.mocked(regulationService.changeProcedure)
      .mockResolvedValueOnce({ id: 'r1' } as any)
      .mockRejectedValueOnce(new Error('e'));
    vi.mocked(regulationService.scheduleRequest)
      .mockResolvedValueOnce({ confirmationToken: 'TOK-1' } as any)
      .mockRejectedValueOnce(new Error('e'));
    vi.mocked(regulationService.cancelSchedule)
      .mockResolvedValueOnce({ ok: true } as any)
      .mockRejectedValueOnce(new Error('e'));
    vi.mocked(regulationService.validateConfirmationToken)
      .mockResolvedValueOnce({ confirmationToken: 'TOK-1' } as any)
      .mockRejectedValueOnce(new Error('e'));
    vi.mocked(regulationService.createQuota)
      .mockResolvedValueOnce({ id: 'q1' } as any)
      .mockRejectedValueOnce(new Error('e'));

    const w = createHookWrapper();
    const m1 = renderHook(() => useCreateRegulationRequest(), { wrapper: w });
    const m2 = renderHook(() => useResubmitRegulationRequest(), { wrapper: w });
    const m3 = renderHook(() => useCancelBySolicitor(), { wrapper: w });
    const m4 = renderHook(() => useEvaluateRegulationRequest(), { wrapper: w });
    const m5 = renderHook(() => useChangeRegulationProcedure(), { wrapper: w });
    const m6 = renderHook(() => useScheduleRegulationRequest(), { wrapper: w });
    const m7 = renderHook(() => useCancelRegulationSchedule(), { wrapper: w });
    const m8 = renderHook(() => useValidateRegulationToken(), { wrapper: w });
    const m9 = renderHook(() => useCreateRegulationQuota(), { wrapper: w });

    const fd = new FormData();
    await act(async () => {
      await m1.result.current.mutateAsync(fd);
      await m1.result.current.mutateAsync(fd).catch(() => {});
      await m2.result.current.mutateAsync({ id: 'r1', formData: fd });
      await m2.result.current.mutateAsync({ id: 'r1', formData: fd }).catch(() => {});
      await m3.result.current.mutateAsync({ id: 'r1', justification: 'x' });
      await m3.result.current.mutateAsync({ id: 'r1', justification: 'x' }).catch(() => {});
      await m4.result.current.mutateAsync({ id: 'r1', decision: 'AUTORIZAR', justification: 'ok' });
      await m4.result.current.mutateAsync({ id: 'r1', decision: 'NEGAR', justification: 'no' }).catch(() => {});
      await m5.result.current.mutateAsync({ id: 'r1', payload: { justification: 'chg' } });
      await m5.result.current.mutateAsync({ id: 'r1', payload: { justification: 'chg' } }).catch(() => {});
      await m6.result.current.mutateAsync({
        id: 'r1',
        payload: { executingHealthCenterId: 'hc1', targetDate: '2026-05-01', justification: 'ok' },
      });
      await m6.result.current
        .mutateAsync({
          id: 'r1',
          payload: { executingHealthCenterId: 'hc1', targetDate: '2026-05-01', justification: 'ok' },
        })
        .catch(() => {});
      await m7.result.current.mutateAsync({ id: 'r1', payload: { justification: 'cancel' } });
      await m7.result.current.mutateAsync({ id: 'r1', payload: { justification: 'cancel' } }).catch(() => {});
      await m8.result.current.mutateAsync({ token: 'TOK-1' });
      await m8.result.current.mutateAsync({ token: 'BAD' }).catch(() => {});
      await m9.result.current.mutateAsync({} as any);
      await m9.result.current.mutateAsync({} as any).catch(() => {});
    });

    expect(toast.success).toHaveBeenCalledTimes(9);
    expect(toast.error).toHaveBeenCalledTimes(9);
  });
});

describe('useSchedules hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
  });

  it('fetches dependencies, schedules, schedule, slots, conflicts and runs mutations', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({ data: { healthCenters: [], procedureGroups: [], procedures: [], doctors: [], cbos: [] } })
      .mockResolvedValueOnce({ data: [{ id: 's1' }] })
      .mockResolvedValueOnce({ data: { id: 's1' } })
      .mockResolvedValueOnce({ data: [{ id: 'slot1' }] });
    vi.mocked(queryEsusOpenSearch).mockResolvedValueOnce({ hits: { hits: [{ _id: 'e1' }] } });
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: { hasBlockingConflict: false, hasWarning: false, conflicts: [] } })
      .mockResolvedValueOnce({ data: { id: 's2' } })
      .mockResolvedValueOnce({ data: { booked: true } });
    vi.mocked(api.put).mockResolvedValueOnce({ data: { id: 's1' } });
    vi.mocked(api.patch)
      .mockResolvedValueOnce({ data: { isActive: false } })
      .mockResolvedValueOnce({ data: { blockedDates: ['2026-05-01'] } });
    vi.mocked(api.delete).mockResolvedValueOnce({ data: { ok: true } });

    const w = createHookWrapper();
    const dep = renderHook(() => useScheduleDependencies({ healthCenterId: 'hc1' }), { wrapper: w });
    const list = renderHook(() => useSchedules({ activeOnly: 'true' }), { wrapper: w });
    const one = renderHook(() => useSchedule('s1'), { wrapper: w });
    const slots = renderHook(() => useAvailableSlots('p1', { executingHealthCenterId: 'hc1' }), { wrapper: w });
    const conf = renderHook(
      () =>
        useCheckScheduleConflicts({
          doctorId: 'd1',
          doctorName: 'Dr. Test',
          doctorCns: '123',
          doctorCpf: '456',
          startDate: '2026-05-01',
          endDate: '2026-05-31',
          startTime: '08:00',
          endTime: '12:00',
          daysOfWeek: ['MONDAY'],
        }),
      { wrapper: w },
    );

    await waitFor(() => expect(dep.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(one.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(slots.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(conf.result.current.isSuccess).toBe(true));

    const c = renderHook(() => useCreateSchedule(), { wrapper: w });
    const u = renderHook(() => useUpdateSchedule(), { wrapper: w });
    const t = renderHook(() => useToggleScheduleActive(), { wrapper: w });
    const b = renderHook(() => useToggleBlockDate(), { wrapper: w });
    const d = renderHook(() => useDeleteSchedule(), { wrapper: w });
    const book = renderHook(() => useBookSlot(), { wrapper: w });

    await act(async () => {
      await c.result.current.mutateAsync({ doctorId: 'd1' });
      await book.result.current.mutateAsync({ slotId: 'slot1', regulationRequestId: 'req1' });
      await u.result.current.mutateAsync({ id: 's1', data: { notes: 'x' } });
      await t.result.current.mutateAsync('s1');
      await b.result.current.mutateAsync({ id: 's1', date: '2026-05-01' });
      await d.result.current.mutateAsync('s1');
    });

    expect(api.delete).toHaveBeenCalledWith('/schedules/s1');
  });
});

describe('useEsusImport hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
  });

  it('fetches config/jobs and runs a full import successfully', async () => {
    vi.mocked(esusImportService.getConfig).mockResolvedValue({ endpoint: 'http://esus' } as any);
    vi.mocked(esusImportService.getJobs).mockResolvedValue([{ id: 'j1' }] as any);
    vi.mocked(esusImportService.createJob).mockResolvedValue({ id: 'job-12345678' } as any);
    vi.mocked(esusImportService.fetchBatch).mockResolvedValueOnce({
      hits: [{ _id: '1', _source: { a: 1 }, sort: [1] }],
    } as any);
    vi.mocked(esusImportService.processBatch).mockResolvedValueOnce({
      processed: 1,
      patientsCreated: 1,
      patientsUpdated: 0,
      patientsDeceasedSkipped: 0,
      requestsCreated: 1,
      requestsUpdated: 0,
      requestsSkippedStatus: 0,
      healthCentersCreated: 1,
      proceduresCreated: 1,
      doctorsProcessed: 1,
    });
    vi.mocked(esusImportService.completeJob).mockResolvedValue({ id: 'job-12345678', status: 'COMPLETED' } as any);

    const w = createHookWrapper();
    const cfg = renderHook(() => useEsusConfig(), { wrapper: w });
    const jobs = renderHook(() => useEsusImportJobs(), { wrapper: w });
    const runner = renderHook(() => useRunEsusImport(), { wrapper: w });

    await waitFor(() => expect(cfg.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(jobs.result.current.isSuccess).toBe(true));

    await act(async () => {
      await runner.result.current.startImport({
        config: { endpoint: 'http://esus' } as any,
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        previewResult: { totalHits: 1 } as any,
        batchSize: 10,
      });
    });

    expect(runner.result.current.isRunning).toBe(false);
    expect(runner.result.current.totals.patientsCreated).toBe(1);
    expect(esusImportService.completeJob).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalled();
  });

  it('handles createJob failure and batch processing error in useRunEsusImport', async () => {
    vi.mocked(esusImportService.createJob)
      .mockRejectedValueOnce(new Error('API down'))
      .mockResolvedValueOnce({ id: 'job-err12345' } as any);
    vi.mocked(esusImportService.fetchBatch).mockRejectedValueOnce(new Error('OpenSearch error'));
    vi.mocked(esusImportService.failJob).mockResolvedValue({} as any);

    const w = createHookWrapper();
    const runner = renderHook(() => useRunEsusImport(), { wrapper: w });

    await act(async () => {
      await runner.result.current.startImport({
        config: {} as any,
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        previewResult: { totalHits: 5 } as any,
      });
    });
    expect(toast.error).toHaveBeenCalledWith('Não foi possível iniciar o job no servidor.');

    await act(async () => {
      await runner.result.current.startImport({
        config: {} as any,
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        previewResult: { totalHits: 5 } as any,
      });
    });
    expect(esusImportService.failJob).toHaveBeenCalledWith('job-err12345', 'OpenSearch error');
  });
});
