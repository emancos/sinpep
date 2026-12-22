import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createHookWrapper, setTestAuth } from '../../test/test-utils';
import api from '../../services/api';
import { toast } from 'sonner';
import {
  useRequests,
  useRequest,
  useCreateRequest,
  useUpdateRequest,
  useUpdateRequestStatus,
  useDeleteRequest,
  useImportSchedules,
  useSisregFicha,
  useEmailRecipients,
  useSendRequestEmail,
} from '../useRequests';
import { useSisregBridge } from '../useSisregBridge';
import {
  useExtractOfficial,
  useOfficialExtractions,
  useOfficialExtractionById,
  useNotifications,
  useOfficialAppointmentDetails,
} from '../useSisregOfficial';
import { useSisregSync } from '../useSisregSync';
import { useSocket } from '../../contexts/SocketContext';

vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    info: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../../contexts/SocketContext', () => ({
  useSocket: vi.fn(),
}));

describe('useRequests hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
  });

  it('queries requests, single request, sisreg ficha, email recipients and runs mutations', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({ data: { data: [], total: 0 } })
      .mockResolvedValueOnce({ data: { id: 'req1' } })
      .mockResolvedValueOnce({ data: { ficha: 'ok' } })
      .mockResolvedValueOnce({ data: [{ id: 'e1', email: 'a@b.com' }] });
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: { id: 'req2' } })
      .mockResolvedValueOnce({ data: { successCount: 1, notFoundCount: 0, errorCount: 0, errors: [] } })
      .mockResolvedValueOnce({ data: { success: true, message: 'Sent' } });
    vi.mocked(api.put).mockResolvedValueOnce({ data: { id: 'req1' } });
    vi.mocked(api.patch).mockResolvedValueOnce({ data: { id: 'req1', status: 'AGENDADO' } });
    vi.mocked(api.delete).mockResolvedValueOnce({ data: {} });

    const w = createHookWrapper();
    const list = renderHook(() => useRequests({ page: 1, limit: 10 }), { wrapper: w });
    const one = renderHook(() => useRequest('req1'), { wrapper: w });
    const ficha = renderHook(() => useSisregFicha('123', true), { wrapper: w });
    const recips = renderHook(() => useEmailRecipients(), { wrapper: w });

    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(one.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(ficha.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(recips.result.current.isSuccess).toBe(true));

    const create = renderHook(() => useCreateRequest(), { wrapper: w });
    const update = renderHook(() => useUpdateRequest(), { wrapper: w });
    const status = renderHook(() => useUpdateRequestStatus(), { wrapper: w });
    const del = renderHook(() => useDeleteRequest(), { wrapper: w });
    const imp = renderHook(() => useImportSchedules(), { wrapper: w });
    const send = renderHook(() => useSendRequestEmail(), { wrapper: w });

    await act(async () => {
      await create.result.current.mutateAsync(new FormData());
      await update.result.current.mutateAsync({ id: 'req1', data: { priority: 'ALTA' } });
      await status.result.current.mutateAsync({ id: 'req1', status: 'AGENDADO' });
      await del.result.current.mutateAsync('req1');
      await imp.result.current.mutateAsync(new File(['csv'], 's.csv'));
      await send.result.current.mutateAsync({ id: 'req1', recipientEmail: 'a@b.com' });
    });

    expect(api.delete).toHaveBeenCalled();
  });
});

describe('useSisregBridge, useSisregOfficial & useSisregSync', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
  });

  it('handles proxy_request with and without extension installed', () => {
    const handlers: Record<string, any> = {};
    const mockSocket = {
      on: vi.fn((ev, fn) => {
        handlers[ev] = fn;
      }),
      off: vi.fn(),
      emit: vi.fn(),
    };
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    // Without extension
    vi.mocked(useSocket).mockReturnValue({ socket: mockSocket as any, isConnected: true, extensionInstalled: false });
    const h1 = renderHook(() => useSisregBridge());
    handlers['proxy_request']({ requestId: 'r1', url: 'http://sisreg' });
    expect(mockSocket.emit).toHaveBeenCalledWith(
      'proxy_response',
      expect.objectContaining({ requestId: 'r1' }),
    );
    h1.unmount();

    // With extension
    vi.mocked(useSocket).mockReturnValue({ socket: mockSocket as any, isConnected: true, extensionInstalled: true });
    const postSpy = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const h2 = renderHook(() => useSisregBridge());
    handlers['proxy_request']({ requestId: 'r2', url: 'http://sisreg', method: 'GET' });
    expect(postSpy).toHaveBeenCalled();

    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        data: { source: 'EXTENSION', requestId: 'r2', response: { status: 200 } },
      }),
    );
    expect(mockSocket.emit).toHaveBeenCalledWith('proxy_response', {
      requestId: 'r2',
      response: { status: 200 },
    });

    h2.unmount();
    postSpy.mockRestore();
    logSpy.mockRestore();
    errSpy.mockRestore();
  });

  it('queries and mutates useSisregOfficial', async () => {
    vi.mocked(api.post).mockResolvedValue({ data: { id: 'ext1' } });
    vi.mocked(api.get).mockImplementation(async (url: string) => {
      if (url.includes('/extractions/ext1')) return { data: { id: 'ext1', items: [] } };
      if (url.includes('/extractions')) return { data: [{ id: 'ext1' }] };
      if (url.includes('/notifications')) return { data: [{ id: 'n1' }] };
      return { data: { code: '123' } };
    });

    const w = createHookWrapper();
    const ext = renderHook(() => useExtractOfficial(), { wrapper: w });
    const list = renderHook(() => useOfficialExtractions(), { wrapper: w });
    const byId = renderHook(() => useOfficialExtractionById('ext1'), { wrapper: w });
    const notif = renderHook(() => useNotifications(), { wrapper: w });
    const det = renderHook(() => useOfficialAppointmentDetails('123'), { wrapper: w });

    await act(async () => {
      await ext.result.current.mutateAsync({ startDate: '2026-01-01', endDate: '2026-01-31' });
    });

    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(byId.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(notif.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(det.result.current.isSuccess).toBe(true));
  });

  it('executes all useSisregSync mutations (success, zero updates, error)', async () => {
    vi.mocked(api.post)
      .mockResolvedValueOnce({ data: [{ syncStatus: 'Sucesso' }] })
      .mockResolvedValueOnce({ data: [{ syncStatus: 'Ignorado' }] })
      .mockRejectedValueOnce(new Error('e1'))
      .mockResolvedValueOnce({ data: { success: true, message: 'Replied' } })
      .mockRejectedValueOnce(new Error('e2'))
      .mockResolvedValueOnce({ data: [{ syncStatus: 'Sucesso' }] })
      .mockResolvedValueOnce({ data: [] })
      .mockRejectedValueOnce(new Error('e3'))
      .mockResolvedValueOnce({ data: [{ syncStatus: 'Sucesso' }] })
      .mockResolvedValueOnce({ data: [] })
      .mockRejectedValueOnce(new Error('e4'))
      .mockResolvedValueOnce({ data: [{ syncStatus: 'Sucesso' }] })
      .mockResolvedValueOnce({ data: [] })
      .mockRejectedValueOnce(new Error('e5'));

    const w = createHookWrapper();
    const { result } = renderHook(() => useSisregSync(), { wrapper: w });
    const range = { startDate: '2026-01-01', endDate: '2026-01-31' };

    await act(async () => {
      await result.current.syncReturned.mutateAsync(range);
      await result.current.syncReturned.mutateAsync(range);
      await result.current.syncReturned.mutateAsync(range).catch(() => {});
      await result.current.replyReturned.mutateAsync({ requestCode: '1', action: 'R', justification: 'ok' });
      await result.current.replyReturned.mutateAsync({ requestCode: '1', action: 'R', justification: 'ok' }).catch(() => {});
      await result.current.syncCanceled.mutateAsync(range);
      await result.current.syncCanceled.mutateAsync(range);
      await result.current.syncCanceled.mutateAsync(range).catch(() => {});
      await result.current.syncReRequested.mutateAsync(range);
      await result.current.syncReRequested.mutateAsync(range);
      await result.current.syncReRequested.mutateAsync(range).catch(() => {});
      await result.current.syncDenied.mutateAsync(range);
      await result.current.syncDenied.mutateAsync(range);
      await result.current.syncDenied.mutateAsync(range).catch(() => {});
    });

    expect(toast.success).toHaveBeenCalledTimes(5);
    expect(toast.info).toHaveBeenCalledTimes(4);
    expect(toast.error).toHaveBeenCalledTimes(5);
  });
});
