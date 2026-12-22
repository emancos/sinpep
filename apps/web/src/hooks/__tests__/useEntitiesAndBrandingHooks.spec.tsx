import React from 'react';
import { renderHook, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { createHookWrapper, createTestQueryClient, setTestAuth } from '../../test/test-utils';
import api from '../../services/api';
import axios from 'axios';
import {
  useHealthAgents,
  useDeleteHealthAgent,
  useToggleHealthAgentActive,
  useCreateHealthAgent,
  useUpdateHealthAgent,
} from '../useHealthAgents';
import {
  isUbsOrPsfHealthCenter,
  useHealthCenters,
  useHealthCenter,
  useCreateHealthCenter,
  useUpdateHealthCenter,
  useDeleteHealthCenter,
  useToggleHealthCenterActive,
} from '../useHealthCenters';
import {
  useMedicalRecords,
  useCreateMedicalRecord,
  useRecentMedicalRecords,
} from '../useMedicalRecords';
import {
  useMunicipalities,
  useCreateMunicipality,
  useUpdateMunicipality,
  useDeleteMunicipality,
  useUploadCoatOfArms,
} from '../useMunicipalitiesAdmin';
import { useMunicipalityBranding } from '../useMunicipalityBranding';
import {
  useSpecialties,
  useSpecialty,
  useCreateSpecialty,
  useUpdateSpecialty,
  useToggleSpecialtyActive,
  useDeleteSpecialty,
} from '../useSpecialties';

vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

vi.mock('axios', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('useHealthAgents & useHealthCenters', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
  });

  it('detects UBS/PSF health centers accurately', () => {
    expect(isUbsOrPsfHealthCenter({ name: 'UBS Centro' })).toBe(true);
    expect(isUbsOrPsfHealthCenter({ name: 'Unidade Básica Norte' })).toBe(true);
    expect(isUbsOrPsfHealthCenter({ noFantasia: 'Posto de Saúde Sul' })).toBe(true);
    expect(isUbsOrPsfHealthCenter({ name: 'Hospital Municipal' })).toBe(false);
    expect(isUbsOrPsfHealthCenter(undefined)).toBe(false);
  });

  it('queries and mutates health agents', async () => {
    vi.mocked(api.get).mockResolvedValueOnce({ data: { data: [], total: 0 } });
    vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 'ha1' } });
    vi.mocked(api.put).mockResolvedValueOnce({ data: { id: 'ha1' } });
    vi.mocked(api.patch).mockResolvedValueOnce({ data: {} });
    vi.mocked(api.delete).mockResolvedValueOnce({ data: {} });

    const w = createHookWrapper();
    const q = renderHook(() => useHealthAgents({ page: 1, limit: 10 }), { wrapper: w });
    await waitFor(() => expect(q.result.current.isSuccess).toBe(true));

    const c = renderHook(() => useCreateHealthAgent(), { wrapper: w });
    const u = renderHook(() => useUpdateHealthAgent(), { wrapper: w });
    const t = renderHook(() => useToggleHealthAgentActive(), { wrapper: w });
    const d = renderHook(() => useDeleteHealthAgent(), { wrapper: w });

    await act(async () => {
      await c.result.current.mutateAsync({ name: 'Agente 1' });
      await u.result.current.mutateAsync({ id: 'ha1', data: { name: 'Agente 2' } });
      await t.result.current.mutateAsync('ha1');
      await d.result.current.mutateAsync('ha1');
    });

    expect(api.post).toHaveBeenCalledWith('/health-agents', { name: 'Agente 1' });
    expect(api.put).toHaveBeenCalledWith('/health-agents/ha1', { name: 'Agente 2' });
    expect(api.patch).toHaveBeenCalledWith('/health-agents/ha1/toggle-active', {});
    expect(api.delete).toHaveBeenCalledWith('/health-agents/ha1');
  });

  it('queries and mutates health centers', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({ data: { data: [], total: 0 } })
      .mockResolvedValueOnce({ data: { id: 'hc1', name: 'UBS 1', healthAgents: [], patients: [] } });
    vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 'hc2' } });
    vi.mocked(api.put).mockResolvedValueOnce({ data: { id: 'hc1' } });
    vi.mocked(api.patch).mockResolvedValueOnce({ data: {} });
    vi.mocked(api.delete).mockResolvedValueOnce({ data: {} });

    const w = createHookWrapper();
    const list = renderHook(() => useHealthCenters({ page: 1, limit: 10 }), { wrapper: w });
    const one = renderHook(() => useHealthCenter('hc1'), { wrapper: w });
    await waitFor(() => expect(list.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(one.result.current.isSuccess).toBe(true));

    const c = renderHook(() => useCreateHealthCenter(), { wrapper: w });
    const u = renderHook(() => useUpdateHealthCenter(), { wrapper: w });
    const t = renderHook(() => useToggleHealthCenterActive(), { wrapper: w });
    const d = renderHook(() => useDeleteHealthCenter(), { wrapper: w });

    await act(async () => {
      await c.result.current.mutateAsync({ name: 'UBS Nova' });
      await u.result.current.mutateAsync({ id: 'hc1', data: { name: 'UBS Atual' } });
      await t.result.current.mutateAsync('hc1');
      await d.result.current.mutateAsync('hc1');
    });

    expect(api.delete).toHaveBeenCalledWith('/health-centers/hc1');
  });
});

describe('useMedicalRecords', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
  });

  it('fetches patient records, recent records, and creates medical record', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({ data: { data: [], total: 0 } })
      .mockResolvedValueOnce({ data: { isDoctor: true, specialties: [], total: 0, data: [] } });
    vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 'mr1' } });

    const w = createHookWrapper();
    const q1 = renderHook(() => useMedicalRecords('p1'), { wrapper: w });
    const q2 = renderHook(() => useRecentMedicalRecords(), { wrapper: w });
    await waitFor(() => expect(q1.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(q2.result.current.isSuccess).toBe(true));

    const create = renderHook(() => useCreateMedicalRecord(), { wrapper: w });
    const fd = new FormData();
    await act(async () => {
      await create.result.current.mutateAsync({ patientId: 'p1', formData: fd });
    });

    expect(api.post).toHaveBeenCalledWith(
      '/patients/p1/medical-records',
      fd,
      expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } }),
    );
  });
});

describe('useMunicipalitiesAdmin & useMunicipalityBranding', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    setTestAuth();
  });

  it('queries and mutates municipalities admin endpoints', async () => {
    vi.mocked(axios.get).mockResolvedValueOnce({ data: [{ id: 'm1', slug: 'cidade' }] });
    vi.mocked(axios.post)
      .mockResolvedValueOnce({ data: { id: 'm2' } })
      .mockResolvedValueOnce({ data: { coatOfArmsUrl: '/uploads/coat.png' } });
    vi.mocked(axios.put).mockResolvedValueOnce({ data: { id: 'm1' } });
    vi.mocked(axios.delete).mockResolvedValueOnce({ data: { ok: true } });

    const w = createHookWrapper();
    const q = renderHook(() => useMunicipalities('cid'), { wrapper: w });
    await waitFor(() => expect(q.result.current.isSuccess).toBe(true));

    const c = renderHook(() => useCreateMunicipality(), { wrapper: w });
    const u = renderHook(() => useUpdateMunicipality(), { wrapper: w });
    const d = renderHook(() => useDeleteMunicipality(), { wrapper: w });
    const up = renderHook(() => useUploadCoatOfArms(), { wrapper: w });

    const file = new File(['img'], 'brasao.png', { type: 'image/png' });
    await act(async () => {
      await c.result.current.mutateAsync({ name: 'Cidade B' });
      await u.result.current.mutateAsync({ id: 'm1', data: { name: 'Cidade A' } });
      await d.result.current.mutateAsync('m1');
      await up.result.current.mutateAsync({ id: 'm1', file });
    });

    expect(axios.delete).toHaveBeenCalled();
  });

  it('resolves municipality branding from URL param and getAssetUrl helper', async () => {
    vi.mocked(axios.get).mockResolvedValueOnce({
      data: { id: 'm1', slug: 'fortaleza', name: 'Fortaleza', coatOfArmsUrl: '/uploads/f.png' },
    });

    const qc = createTestQueryClient();
    const wrapper = ({ children }: { children: React.ReactNode }) => (
      <QueryClientProvider client={qc}>
        <MemoryRouter initialEntries={['/?m=Fortaleza']}>{children}</MemoryRouter>
      </QueryClientProvider>
    );

    const { result } = renderHook(() => useMunicipalityBranding(), { wrapper });
    await waitFor(() => expect(result.current.branding.slug).toBe('fortaleza'));

    expect(result.current.activeSlug).toBe('fortaleza');
    expect(localStorage.getItem('sinpep_active_municipality')).toBe('fortaleza');
    expect(result.current.getAssetUrl(null)).toBe('/brasao.png');
    expect(result.current.getAssetUrl('https://cdn/img.png')).toBe('https://cdn/img.png');
    expect(result.current.getAssetUrl('/uploads/x.png')).toContain('/uploads/x.png');
    expect(result.current.getAssetUrl('/custom.png')).toBe('/custom.png');
  });
});

describe('useSpecialties', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('queries specialties with boolean and object params and runs mutations', async () => {
    vi.mocked(api.get)
      .mockResolvedValueOnce({ data: { data: [], total: 0 } })
      .mockResolvedValueOnce({ data: { data: [], total: 0 } })
      .mockResolvedValueOnce({ data: { id: 's1', name: 'Cardio' } });
    vi.mocked(api.post).mockResolvedValueOnce({ data: { id: 's2' } });
    vi.mocked(api.patch)
      .mockResolvedValueOnce({ data: { id: 's1' } })
      .mockResolvedValueOnce({ data: { id: 's1' } });
    vi.mocked(api.delete).mockResolvedValueOnce({ data: { ok: true } });

    const w = createHookWrapper();
    const q1 = renderHook(() => useSpecialties(true), { wrapper: w });
    const q2 = renderHook(() => useSpecialties({ search: 'car' }), { wrapper: w });
    const q3 = renderHook(() => useSpecialty('s1'), { wrapper: w });
    await waitFor(() => expect(q1.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(q2.result.current.isSuccess).toBe(true));
    await waitFor(() => expect(q3.result.current.isSuccess).toBe(true));

    const c = renderHook(() => useCreateSpecialty(), { wrapper: w });
    const u = renderHook(() => useUpdateSpecialty(), { wrapper: w });
    const t = renderHook(() => useToggleSpecialtyActive(), { wrapper: w });
    const d = renderHook(() => useDeleteSpecialty(), { wrapper: w });

    await act(async () => {
      await c.result.current.mutateAsync({ name: 'Neuro' });
      await u.result.current.mutateAsync({ id: 's1', name: 'Cardiologia' });
      await t.result.current.mutateAsync('s1');
      await d.result.current.mutateAsync('s1');
    });

    expect(api.delete).toHaveBeenCalledWith('/specialties/s1');
  });
});
