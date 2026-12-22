import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createHookWrapper, setTestAuth, resetTestAuth } from '../../test/test-utils';
import api, { handleUnauthorizedSession } from '../../services/api';
import { fetchAuthenticatedFileBlob } from '../../utils/storageUrl';
import { isTokenExpired } from '../../utils/token';
import {
  usePatients,
  checkPatientUnique,
  useUpdatePatientAttention,
  usePatient,
  usePatientEditHistory,
  useDeletePatient,
  useCreatePatient,
  useUpdatePatient,
  useTogglePatientActive,
} from '../usePatients';
import {
  useUpdateProfile,
  useUsersQuery,
  useUser,
  usePermissions,
  useProfiles,
  useCreateUser,
  useUpdateUser,
  useDeleteUser,
  useToggleUserActive,
} from '../useUsers';
import { useGeneralReport, useRegulatoryCenterReport } from '../useReports';
import { usePermission } from '../usePermission';
import { useSecureBlobUrl } from '../useSecureBlobUrl';
import { useSessionMonitor } from '../useSessionMonitor';
import { useAuthStore } from '../../store/useAuthStore';

vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
  handleUnauthorizedSession: vi.fn(),
}));

vi.mock('../../utils/storageUrl', () => ({
  resolveStorageFileUrl: vi.fn((u?: string | null) => u || null),
  fetchAuthenticatedFileBlob: vi.fn(),
}));

vi.mock('../../utils/token', () => ({
  isTokenExpired: vi.fn(() => false),
}));

describe('usePatients hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
  });

  it('fetches patients, single patient, history, checkPatientUnique and runs mutations', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({ data: { data: [], total: 0 } })
      .mockResolvedValueOnce({ data: { id: 'p1', name: 'Ana' } })
      .mockResolvedValueOnce({ data: [{ id: 'h1' }] })
      .mockResolvedValueOnce({ data: { isUnique: true } });
    vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 'p2' } });
    vi.mocked(api.put).mockResolvedValueOnce({ data: { id: 'p1' } });
    vi.mocked(api.patch)
      .mockResolvedValueOnce({ data: { id: 'p1', attentionLevel: 2 } })
      .mockResolvedValueOnce({ data: {} });
    vi.mocked(api.delete).mockResolvedValueOnce({ data: {} });

    const w = createHookWrapper();
    const list = renderHook(() => usePatients({ page: 1, limit: 10 }), { wrapper: w });
    const one = renderHook(() => usePatient('p1'), { wrapper: w });
    const hist = renderHook(() => usePatientEditHistory('p1'), { wrapper: w });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(one.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(hist.result.current.isSuccess).toBe(true));

    const unique = await checkPatientUnique('tok', { cpf: '123' });
    expect(unique.isUnique).toBe(true);

    const create = renderHook(() => useCreatePatient(), { wrapper: w });
    const update = renderHook(() => useUpdatePatient(), { wrapper: w });
    const att = renderHook(() => useUpdatePatientAttention(), { wrapper: w });
    const toggle = renderHook(() => useTogglePatientActive(), { wrapper: w });
    const del = renderHook(() => useDeletePatient(), { wrapper: w });

    await act(async () => {
      await create.result.current.mutateAsync({
        name: 'Bia',
        cpf: '123',
        birthDate: '1990-01-01',
        gender: 'F',
        healthCenterId: 'hc1',
      });
      await update.result.current.mutateAsync({ id: 'p1', data: { name: 'Ana 2' } });
      await att.result.current.mutateAsync({ id: 'p1', attentionLevel: 2, attentionNotes: 'Obs' });
      await toggle.result.current.mutateAsync('p1');
      await del.result.current.mutateAsync('p1');
    });

    expect(api.delete).toHaveBeenCalledWith('/patients/p1');
  });
});

describe('useUsers & useReports & usePermission', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['patients:read', 'admin:access'] });
  });

  it('checks permissions via usePermission', () => {
    const { result } = renderHook(() => usePermission());
    expect(result.current.hasPermission('patients:read')).toBe(true);
    expect(result.current.hasPermission('missing:perm')).toBe(false);
  });

  it('queries users, profiles, permissions, reports and mutates users/profile', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({ data: [{ id: 'u1' }] })
      .mockResolvedValueOnce({ data: { id: 'u1' } })
      .mockResolvedValueOnce({ data: [{ id: 'perm1' }] })
      .mockResolvedValueOnce({ data: [{ id: 'prof1' }] })
      .mockResolvedValueOnce({ data: [{ id: 'rep1' }] })
      .mockResolvedValueOnce({ data: [{ regulatoryCenter: 'C1', total: 1 }] });
    vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 'u2' } });
    vi.mocked(api.put)
      .mockResolvedValueOnce({ data: { name: 'Updated', phone: '999', avatar: '/a.png', sisregUsername: 'sis' } })
      .mockResolvedValueOnce({ data: { id: 'u1' } });
    vi.mocked(api.patch).mockResolvedValueOnce({ data: { ok: true } });
    vi.mocked(api.delete).mockResolvedValueOnce({ data: { ok: true } });

    const w = createHookWrapper();
    const uq = renderHook(() => useUsersQuery(true), { wrapper: w });
    const u1 = renderHook(() => useUser('u1'), { wrapper: w });
    const perms = renderHook(() => usePermissions(), { wrapper: w });
    const profs = renderHook(() => useProfiles(), { wrapper: w });
    const rep1 = renderHook(() => useGeneralReport({ status: 'PENDING' }), { wrapper: w });
    const rep2 = renderHook(() => useRegulatoryCenterReport({ status: 'PENDING' }), { wrapper: w });

    await waitFor(() => expect(uq.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(u1.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(perms.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(profs.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(rep1.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(rep2.result.current.isSuccess).toBe(true));

    const upProf = renderHook(() => useUpdateProfile(), { wrapper: w });
    const create = renderHook(() => useCreateUser(), { wrapper: w });
    const update = renderHook(() => useUpdateUser(), { wrapper: w });
    const toggle = renderHook(() => useToggleUserActive(), { wrapper: w });
    const del = renderHook(() => useDeleteUser(), { wrapper: w });

    await act(async () => {
      await upProf.result.current.mutateAsync({
        name: 'Updated',
        phone: '999',
        password: '123',
        avatarFile: new File(['x'], 'a.png'),
        sisregUsername: 'sis',
        sisregPassword: 'sec',
      });
      await create.result.current.mutateAsync({ name: 'New' });
      await update.result.current.mutateAsync({ id: 'u1', name: 'Edit' });
      await toggle.result.current.mutateAsync('u1');
      await del.result.current.mutateAsync('u1');
    });

    expect(useAuthStore.getState().user?.name).toBe('Updated');
    expect(api.delete).toHaveBeenCalledWith('/users/u1');
  });
});

describe('useSecureBlobUrl & useSessionMonitor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:mock-url');
    globalThis.URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('handles empty, data:, success blob fetch and error in useSecureBlobUrl', async () => {
    const empty = renderHook(() => useSecureBlobUrl(null));
    expect(empty.result.current.blobUrl).toBeNull();

    const dataUri = renderHook(() => useSecureBlobUrl('data:image/png;base64,abc'));
    expect(dataUri.result.current.blobUrl).toBe('data:image/png;base64,abc');

    vi.mocked(fetchAuthenticatedFileBlob).mockResolvedValueOnce(new Blob(['img']));
    const loaded = renderHook(() => useSecureBlobUrl('/uploads/file.png'));
    await waitFor(() => expect(loaded.result.current.blobUrl).toBe('blob:mock-url'));
    loaded.unmount();
    expect(globalThis.URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(fetchAuthenticatedFileBlob).mockRejectedValueOnce(new Error('403'));
    const failed = renderHook(() => useSecureBlobUrl('/uploads/secret.png'));
    await waitFor(() => expect(failed.result.current.error?.message).toBe('403'));
    errSpy.mockRestore();
  });

  it('monitors session expiration on mount, focus, visibilitychange, and interval', () => {
    vi.useFakeTimers();
    vi.mocked(isTokenExpired).mockReturnValue(true);

    const { unmount } = renderHook(() => useSessionMonitor());
    expect(handleUnauthorizedSession).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new Event('focus'));
    expect(handleUnauthorizedSession).toHaveBeenCalledTimes(2);

    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(handleUnauthorizedSession).toHaveBeenCalledTimes(3);

    vi.advanceTimersByTime(60 * 1000);
    expect(handleUnauthorizedSession).toHaveBeenCalledTimes(4);

    unmount();

    // Unauthenticated should not trigger
    vi.clearAllMocks();
    resetTestAuth();
    renderHook(() => useSessionMonitor());
    expect(handleUnauthorizedSession).not.toHaveBeenCalled();
  });
});
