import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createHookWrapper, setTestAuth, resetTestAuth } from '../../test/test-utils';
import api from '../../services/api';
import { autoSchedulingService } from '../../services/autoScheduling';
import { toast } from 'sonner';
import {
  useWaitingList,
  useAutoSchedulingRules,
  useCreateAutoSchedulingRule,
  useUpdateAutoSchedulingRule,
  useDeleteAutoSchedulingRule,
  useSimulateAutoScheduling,
  useExecuteAutoScheduling,
  useAutoSchedulingRuns,
} from '../useAutoScheduling';
import { useBpaRecords, useBpaBatches, useBpaActions } from '../useBpa';
import {
  useDashboardSummary,
  useDashboardNotices,
  useCreateNotice,
  useUpdateNotice,
  useDeleteNotice,
} from '../useDashboard';
import {
  useDoctors,
  useDoctor,
  useCurrentDoctor,
  useCreateDoctor,
  useUpdateDoctor,
  useToggleDoctorActive,
  useDeleteDoctor,
} from '../useDoctors';

vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('../../services/autoScheduling', () => ({
  autoSchedulingService: {
    getWaitingList: vi.fn(),
    getRules: vi.fn(),
    createRule: vi.fn(),
    updateRule: vi.fn(),
    deleteRule: vi.fn(),
    simulate: vi.fn(),
    execute: vi.fn(),
    getRuns: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('useAutoScheduling hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
  });

  it('fetches waiting list, rules, and runs', async () => {
    vi.mocked(autoSchedulingService.getWaitingList).mockResolvedValue({ data: [], total: 0 } as any);
    vi.mocked(autoSchedulingService.getRules).mockResolvedValue([{ id: 'r1' }] as any);
    vi.mocked(autoSchedulingService.getRuns).mockResolvedValue([{ id: 'run1' }] as any);

    const w = createHookWrapper();
    const q1 = renderHook(() => useWaitingList({ page: 1 }), { wrapper: w });
    const q2 = renderHook(() => useAutoSchedulingRules(), { wrapper: w });
    const q3 = renderHook(() => useAutoSchedulingRuns(), { wrapper: w });

    await waitFor(() => expect(q1.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(q2.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(q3.result.current.isSuccess).toBe(true));

    expect(autoSchedulingService.getWaitingList).toHaveBeenCalledWith({ page: 1 });
    expect(q2.result.current.data).toEqual([{ id: 'r1' }]);
    expect(q3.result.current.data).toEqual([{ id: 'run1' }]);
  });

  it('handles create/update/delete/simulate/execute mutations (success and error)', async () => {
    vi.mocked(autoSchedulingService.createRule).mockResolvedValueOnce({ id: 'r1' } as any);
    vi.mocked(autoSchedulingService.createRule).mockRejectedValueOnce({ response: { data: { message: 'Err create' } } });
    vi.mocked(autoSchedulingService.updateRule).mockResolvedValueOnce({ id: 'r1' } as any);
    vi.mocked(autoSchedulingService.updateRule).mockRejectedValueOnce(new Error('fail'));
    vi.mocked(autoSchedulingService.deleteRule).mockResolvedValueOnce(undefined as any);
    vi.mocked(autoSchedulingService.deleteRule).mockRejectedValueOnce(new Error('fail'));
    vi.mocked(autoSchedulingService.simulate).mockResolvedValueOnce({ matches: [] } as any);
    vi.mocked(autoSchedulingService.execute).mockResolvedValueOnce({ totalConfirmed: 3 } as any);
    vi.mocked(autoSchedulingService.execute).mockRejectedValueOnce(new Error('fail'));

    const w = createHookWrapper();
    const create = renderHook(() => useCreateAutoSchedulingRule(), { wrapper: w });
    const update = renderHook(() => useUpdateAutoSchedulingRule(), { wrapper: w });
    const del = renderHook(() => useDeleteAutoSchedulingRule(), { wrapper: w });
    const sim = renderHook(() => useSimulateAutoScheduling(), { wrapper: w });
    const exec = renderHook(() => useExecuteAutoScheduling(), { wrapper: w });

    await act(async () => {
      await create.result.current.mutateAsync({ name: 'R1' } as any);
      await create.result.current.mutateAsync({ name: 'R2' } as any).catch(() => {});
      await update.result.current.mutateAsync({ id: 'r1', dto: { name: 'R1b' } as any });
      await update.result.current.mutateAsync({ id: 'r1', dto: {} }).catch(() => {});
      await del.result.current.mutateAsync('r1');
      await del.result.current.mutateAsync('r1').catch(() => {});
      await sim.result.current.mutateAsync({ procedureId: 'p1' });
      await exec.result.current.mutateAsync({ matches: [] } as any);
      await exec.result.current.mutateAsync({ matches: [] } as any).catch(() => {});
    });

    expect(toast.success).toHaveBeenCalledTimes(4);
    expect(toast.error).toHaveBeenCalledWith('Err create');
    expect(toast.error).toHaveBeenCalledTimes(4);
  });
});

describe('useBpa hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:test');
    globalThis.URL.revokeObjectURL = vi.fn();
  });

  it('fetches BPA records and batches when authenticated', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: { records: [], total: 0 } });
    vi.mocked(api.get).mockResolvedValueOnce({ data: [{ id: 'b1' }] });

    const w = createHookWrapper();
    const r = renderHook(() => useBpaRecords({ competencia: '202601' }), { wrapper: w });
    const b = renderHook(() => useBpaBatches({ competencia: '202601' }), { wrapper: w });

    await waitFor(() => expect(r.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(b.result.current.isSuccess).toBe(true));
    expect(b.result.current.data).toEqual([{ id: 'b1' }]);
  });

  it('executes BPA actions (exportTxt, exportPdf, createBatch, downloadBatch, deleteBatch)', async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: { fileContent: 'TXT', filename: 'bpa.txt' } })
      .mockRejectedValueOnce(new Error('txt err'))
      .mockResolvedValueOnce({ data: new Blob(['pdf']) })
      .mockRejectedValueOnce(new Error('pdf err'))
      .mockResolvedValueOnce({ data: { id: 'b1' } })
      .mockRejectedValueOnce(new Error('batch err'));
    vi.mocked(api.get)
      .mockResolvedValueOnce({ data: 'CONTENT' })
      .mockRejectedValueOnce(new Error('dl err'));
    vi.mocked(api.delete)
      .mockResolvedValueOnce({ data: { ok: true } })
      .mockRejectedValueOnce(new Error('del err'));

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const w = createHookWrapper();
    const { result } = renderHook(() => useBpaActions(), { wrapper: w });

    await act(async () => {
      await result.current.exportTxt({ competencia: '202601', unitId: 'u1', records: [] });
      await result.current.exportTxt({ competencia: '202601', unitId: 'u1', records: [] }).catch(() => {});
      await result.current.exportPdf({ competencia: '2026/01', unit: 'u1', records: [] });
      await result.current.exportPdf({ competencia: '2026/01', unit: 'u1', records: [] }).catch(() => {});
      await result.current.createBatch({ competencia: '202601', unitId: 'u1', totalRecords: 1, fileContent: 'x' });
      await result.current.createBatch({ competencia: '202601', unitId: 'u1', totalRecords: 1, fileContent: 'x' }).catch(() => {});
      await result.current.downloadBatch({ id: 'b1', competencia: '202601', healthCenter: { cnes: '123' } } as any);
      await result.current.downloadBatch({ id: 'b1', competencia: '202601' } as any);
      await result.current.deleteBatch('b1');
      await result.current.deleteBatch('b1').catch(() => {});
    });

    expect(clickSpy).toHaveBeenCalledTimes(3);
    expect(toast.success).toHaveBeenCalledTimes(5);
    expect(toast.error).toHaveBeenCalledTimes(5);
    clickSpy.mockRestore();
  });
});

describe('useDashboard hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
  });

  it('fetches dashboard summary and notices and mutates notices', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({ data: { profile: 'ADMIN', kpis: {} } })
      .mockResolvedValueOnce({ data: [{ id: 'n1', title: 'Aviso' }] });
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: { id: 'n2' } })
      .mockRejectedValueOnce(new Error('fail'));
    vi.mocked(api.put)
      .mockResolvedValueOnce({ data: { id: 'n1' } })
      .mockRejectedValueOnce(new Error('fail'));
    vi.mocked(api.delete)
      .mockResolvedValueOnce({ data: { ok: true } })
      .mockRejectedValueOnce(new Error('fail'));

    const w = createHookWrapper();
    const s = renderHook(() => useDashboardSummary(), { wrapper: w });
    const n = renderHook(() => useDashboardNotices(), { wrapper: w });
    const c = renderHook(() => useCreateNotice(), { wrapper: w });
    const u = renderHook(() => useUpdateNotice(), { wrapper: w });
    const d = renderHook(() => useDeleteNotice(), { wrapper: w });

    await waitFor(() => expect(s.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(n.result.current.isSuccess).toBe(true));

    await act(async () => {
      await c.result.current.mutateAsync({ title: 'T', content: 'C' });
      await c.result.current.mutateAsync({ title: 'T', content: 'C' }).catch(() => {});
      await u.result.current.mutateAsync({ id: 'n1', payload: { title: 'T2' } });
      await u.result.current.mutateAsync({ id: 'n1', payload: {} }).catch(() => {});
      await d.result.current.mutateAsync('n1');
      await d.result.current.mutateAsync('n1').catch(() => {});
    });

    expect(toast.success).toHaveBeenCalledTimes(3);
    expect(toast.error).toHaveBeenCalledTimes(3);
  });
});

describe('useDoctors hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
  });

  it('fetches doctors list, single doctor, current doctor and runs mutations', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({ data: { data: [{ id: 'd1' }], total: 1 } })
      .mockResolvedValueOnce({ data: { id: 'd1', name: 'Dr. A' } })
      .mockResolvedValueOnce({ data: { id: 'd1', name: 'Dr. Me' } })
      .mockRejectedValueOnce(new Error('not doctor'));
    vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 'd2' } });
    vi.mocked(api.patch)
      .mockResolvedValueOnce({ data: { id: 'd1' } })
      .mockResolvedValueOnce({ data: { id: 'd1', isActive: false } });
    vi.mocked(api.delete).mockResolvedValueOnce({ data: { ok: true } });

    const w = createHookWrapper();
    const list = renderHook(() => useDoctors({ page: 1 }), { wrapper: w });
    const one = renderHook(() => useDoctor('d1'), { wrapper: w });
    const me = renderHook(() => useCurrentDoctor(), { wrapper: w });

    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(one.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(me.result.current.isSuccess).toBe(true));
    expect(me.result.current.data?.id).toBe('d1');

    // Error fallback for useCurrentDoctor
    const w2 = createHookWrapper();
    const meErr = renderHook(() => useCurrentDoctor(), { wrapper: w2 });
    await waitFor(() => expect(meErr.result.current.isSuccess).toBe(true));
    expect(meErr.result.current.data).toBeNull();

    // Disabled when no token
    resetTestAuth();
    const disabled = renderHook(() => useDoctor(undefined), { wrapper: w2 });
    expect(disabled.result.current.fetchStatus).toBe('idle');

    const create = renderHook(() => useCreateDoctor(), { wrapper: w });
    const update = renderHook(() => useUpdateDoctor(), { wrapper: w });
    const toggle = renderHook(() => useToggleDoctorActive(), { wrapper: w });
    const del = renderHook(() => useDeleteDoctor(), { wrapper: w });

    await act(async () => {
      await create.result.current.mutateAsync({ name: 'Dr. B' });
      await update.result.current.mutateAsync({ id: 'd1', name: 'Dr. A2' });
      await toggle.result.current.mutateAsync('d1');
      await del.result.current.mutateAsync('d1');
    });

    expect(api.post).toHaveBeenCalledWith('/doctors', { name: 'Dr. B' });
    expect(api.patch).toHaveBeenCalledWith('/doctors/d1', { name: 'Dr. A2' });
    expect(api.patch).toHaveBeenCalledWith('/doctors/d1/toggle-active', {});
    expect(api.delete).toHaveBeenCalledWith('/doctors/d1');
  });
});
