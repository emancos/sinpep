import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import {
  createHookWrapper,
  createTestQueryClient,
  setTestAuth,
  resetTestAuth,
} from '../../test/test-utils';
import api from '../../services/api';
import {
  useProcedures,
  useProcedure,
  useProcedureGroups,
  useCreateProcedureGroup,
  useUpdateProcedureGroup,
  useDeleteProcedureGroup,
  useToggleProcedureGroupActive,
  useSearchIntegraSusSubgroups,
  useIntegraSusGroups,
  useIntegraSusGroupSubgroups,
  useIntegraSusSubgroupProcedures,
  useImportProcedureGroupFromIntegraSus,
  useCreateProcedure,
  useUpdateProcedure,
  useDeleteProcedure,
  useToggleProcedureActive,
  useSearchIntegraSus,
  useProcedurePreparation,
  useSaveProcedurePreparation,
  useExecutingOffers,
  useUpdateExecutingOffer,
  useProcedureQuotasMatrix,
  useAutoDistributeQuotas,
  useRebalanceQuotas,
  useUpdateExecutingGroupOffer,
  useSyncSisregCatalog,
  usePreviewReallocateIdleQuotas,
  useExecuteReallocateIdleQuotas,
  useIdleReallocationHistory,
} from '../useProcedures';

vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const mockedApi = vi.mocked(api);

describe('useProcedures hooks', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
  });

  describe('queries', () => {
    it('useProcedures fetches paginated procedures when authenticated and skips when unauthenticated', async () => {
      mockedApi.get.mockResolvedValueOnce({ data: { data: [{ id: 'p1' }], total: 1 } });

      const { result } = renderHook(
        () => useProcedures({ page: 1, limit: 10, procedureGroupId: 'g1' }),
        { wrapper: createHookWrapper() },
      );

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith('/procedures', {
        params: { page: 1, limit: 10, procedureGroupId: 'g1' },
      });
      expect(result.current.data).toEqual({ data: [{ id: 'p1' }], total: 1 });

      resetTestAuth();
      const { result: unauth } = renderHook(() => useProcedures({ page: 1, limit: 10 }), {
        wrapper: createHookWrapper(),
      });
      expect(unauth.current.fetchStatus).toBe('idle');
    });

    it('useProcedure fetches single procedure when id and token exist', async () => {
      mockedApi.get.mockResolvedValueOnce({ data: { id: 'p1', name: 'Hemograma' } });

      const { result } = renderHook(() => useProcedure('p1'), {
        wrapper: createHookWrapper(),
      });

      await waitFor(() => expect(result.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith('/procedures/p1');

      const { result: empty } = renderHook(() => useProcedure(''), {
        wrapper: createHookWrapper(),
      });
      expect(empty.current.fetchStatus).toBe('idle');
    });

    it('useProcedureGroups handles includeInactive true and false', async () => {
      mockedApi.get.mockResolvedValueOnce({ data: [{ id: 'g1' }] });
      const { result: activeOnly } = renderHook(() => useProcedureGroups(), {
        wrapper: createHookWrapper(),
      });
      await waitFor(() => expect(activeOnly.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith('/procedure-groups');

      mockedApi.get.mockResolvedValueOnce({ data: [{ id: 'g1' }, { id: 'g2' }] });
      const { result: withInactive } = renderHook(() => useProcedureGroups(true), {
        wrapper: createHookWrapper(),
      });
      await waitFor(() => expect(withInactive.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith('/procedure-groups?includeInactive=true');
    });

    it('IntegraSUS query hooks pass query params and respect enabled guards', async () => {
      mockedApi.get
        .mockResolvedValueOnce({ data: [{ subgrupo_codigo: '01' }] })
        .mockResolvedValueOnce({ data: [{ codigo: '01' }] })
        .mockResolvedValueOnce({ data: [{ subgrupo_codigo: '02' }] })
        .mockResolvedValueOnce({ data: [{ codigo: '0101' }] })
        .mockResolvedValueOnce({ data: [{ id: 's1' }] });

      const r1 = renderHook(() => useSearchIntegraSusSubgroups('cardio', '02', true), {
        wrapper: createHookWrapper(),
      });
      await waitFor(() => expect(r1.result.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith(
        '/procedure-groups/integra-sus/subgroups?search=cardio&grupo=02',
      );

      const r2 = renderHook(() => useIntegraSusGroups('diag', true, true), {
        wrapper: createHookWrapper(),
      });
      await waitFor(() => expect(r2.result.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith(
        '/procedure-groups/integra-sus/groups?search=diag&arvore=true',
      );

      const r3 = renderHook(() => useIntegraSusGroupSubgroups('02', 'lab', true), {
        wrapper: createHookWrapper(),
      });
      await waitFor(() => expect(r3.result.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith(
        '/procedure-groups/integra-sus/groups/02/subgroups?search=lab',
      );

      const r4 = renderHook(() => useIntegraSusSubgroupProcedures('02', '01', true), {
        wrapper: createHookWrapper(),
      });
      await waitFor(() => expect(r4.result.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith(
        '/procedure-groups/integra-sus/groups/02/subgroups/01/procedimentos',
      );

      const r5 = renderHook(() => useSearchIntegraSus('raiox', true), {
        wrapper: createHookWrapper(),
      });
      await waitFor(() => expect(r5.result.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith('/procedures/integra-sus/search', {
        params: { search: 'raiox' },
      });

      const r5Short = renderHook(() => useSearchIntegraSus('a', true), {
        wrapper: createHookWrapper(),
      });
      expect(r5Short.result.current.fetchStatus).toBe('idle');
    });

    it('useProcedurePreparation, useExecutingOffers, useProcedureQuotasMatrix, and useIdleReallocationHistory', async () => {
      mockedApi.get
        .mockResolvedValueOnce({ data: { id: 'prep-1' } })
        .mockResolvedValueOnce({ data: [{ id: 'p1' }] })
        .mockResolvedValueOnce({ data: { totalCapacity: 100 } })
        .mockResolvedValueOnce({ data: { totalCapacity: 200 } })
        .mockResolvedValueOnce({ data: [{ id: 'h1' }] });

      const prep = renderHook(() => useProcedurePreparation('p1'), {
        wrapper: createHookWrapper(),
      });
      await waitFor(() => expect(prep.result.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith('/procedures/p1/preparation');

      const offers = renderHook(() => useExecutingOffers('hc-1', 'g1', true), {
        wrapper: createHookWrapper(),
      });
      await waitFor(() => expect(offers.result.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith('/procedures/executing/hc-1', {
        params: { groupId: 'g1', includeInactive: 'true' },
      });

      const matrixByProc = renderHook(() => useProcedureQuotasMatrix('hc-1', 'p1'), {
        wrapper: createHookWrapper(),
      });
      await waitFor(() => expect(matrixByProc.result.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith('/procedures/quotas/matrix', {
        params: { executingHealthCenterId: 'hc-1', procedureId: 'p1' },
      });

      const matrixByGroup = renderHook(() => useProcedureQuotasMatrix('hc-1', undefined, 'g1'), {
        wrapper: createHookWrapper(),
      });
      await waitFor(() => expect(matrixByGroup.result.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith('/procedures/quotas/matrix', {
        params: { executingHealthCenterId: 'hc-1', procedureGroupId: 'g1' },
      });

      const history = renderHook(() => useIdleReallocationHistory('hc-1', 15), {
        wrapper: createHookWrapper(),
      });
      await waitFor(() => expect(history.result.current.isSuccess).toBe(true));
      expect(mockedApi.get).toHaveBeenCalledWith(
        '/procedures/quotas/reallocate-idle/history?executingHealthCenterId=hc-1&limit=15',
      );
    });
  });

  describe('mutations', () => {
    it('covers procedure group mutations and cache invalidations', async () => {
      const qc = createTestQueryClient();
      const spy = vi.spyOn(qc, 'invalidateQueries');
      const wrapper = createHookWrapper(qc);

      mockedApi.post.mockResolvedValueOnce({ data: { id: 'g1', name: 'Lab' } });
      const create = renderHook(() => useCreateProcedureGroup(), { wrapper });
      await create.result.current.mutateAsync({ name: 'Lab' });
      expect(mockedApi.post).toHaveBeenCalledWith('/procedure-groups', { name: 'Lab' });

      mockedApi.put.mockResolvedValueOnce({ data: { id: 'g1', name: 'Lab 2' } });
      const update = renderHook(() => useUpdateProcedureGroup(), { wrapper });
      await update.result.current.mutateAsync({ id: 'g1', data: { name: 'Lab 2' } });
      expect(mockedApi.put).toHaveBeenCalledWith('/procedure-groups/g1', { name: 'Lab 2' });

      mockedApi.delete.mockResolvedValueOnce({});
      const del = renderHook(() => useDeleteProcedureGroup(), { wrapper });
      await del.result.current.mutateAsync('g1');
      expect(mockedApi.delete).toHaveBeenCalledWith('/procedure-groups/g1');

      mockedApi.patch.mockResolvedValueOnce({});
      const toggle = renderHook(() => useToggleProcedureGroupActive(), { wrapper });
      await toggle.result.current.mutateAsync('g1');
      expect(mockedApi.patch).toHaveBeenCalledWith('/procedure-groups/g1/toggle-active', {});

      mockedApi.post.mockResolvedValueOnce({ data: { group: { id: 'g2' }, importedCount: 5 } });
      const imp = renderHook(() => useImportProcedureGroupFromIntegraSus(), { wrapper });
      await imp.result.current.mutateAsync({ groupCode: '02', subgroupCode: '01' });
      expect(mockedApi.post).toHaveBeenCalledWith('/procedure-groups/import-integra-sus', {
        groupCode: '02',
        subgroupCode: '01',
      });

      expect(spy).toHaveBeenCalledWith({ queryKey: ['procedure-groups'] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ['procedures'] });
      expect(spy).toHaveBeenCalledWith({ queryKey: ['executing-offers'] });
    });

    it('covers procedure CRUD, preparation, offers, quotas, sisreg sync, and reallocation mutations', async () => {
      const qc = createTestQueryClient();
      const spy = vi.spyOn(qc, 'invalidateQueries');
      const wrapper = createHookWrapper(qc);

      mockedApi.post.mockResolvedValueOnce({ data: { id: 'p1' } });
      const createP = renderHook(() => useCreateProcedure(), { wrapper });
      await createP.result.current.mutateAsync({ name: 'RX' });
      expect(mockedApi.post).toHaveBeenCalledWith('/procedures', { name: 'RX' });

      mockedApi.put.mockResolvedValueOnce({ data: { id: 'p1', name: 'RX 2' } });
      const updateP = renderHook(() => useUpdateProcedure(), { wrapper });
      await updateP.result.current.mutateAsync({ id: 'p1', data: { name: 'RX 2' } });
      expect(mockedApi.put).toHaveBeenCalledWith('/procedures/p1', { name: 'RX 2' });
      expect(spy).toHaveBeenCalledWith({ queryKey: ['procedures', 'p1'] });

      mockedApi.delete.mockResolvedValueOnce({});
      const deleteP = renderHook(() => useDeleteProcedure(), { wrapper });
      await deleteP.result.current.mutateAsync('p1');
      expect(mockedApi.delete).toHaveBeenCalledWith('/procedures/p1');

      mockedApi.patch.mockResolvedValueOnce({});
      const toggleP = renderHook(() => useToggleProcedureActive(), { wrapper });
      await toggleP.result.current.mutateAsync('p1');
      expect(mockedApi.patch).toHaveBeenCalledWith('/procedures/p1/toggle-active', {});

      mockedApi.put.mockResolvedValueOnce({ data: { id: 'prep-1' } });
      const savePrep = renderHook(() => useSaveProcedurePreparation(), { wrapper });
      await savePrep.result.current.mutateAsync({
        procedureId: 'p1',
        data: { title: 'Jejum', fastingHours: 8 },
      });
      expect(mockedApi.put).toHaveBeenCalledWith('/procedures/p1/preparation', {
        title: 'Jejum',
        fastingHours: 8,
      });

      mockedApi.put.mockResolvedValueOnce({ data: { ok: true } });
      const updateOffer = renderHook(() => useUpdateExecutingOffer(), { wrapper });
      await updateOffer.result.current.mutateAsync({
        healthCenterId: 'hc-1',
        procedureId: 'p1',
        monthlyQuantity: 50,
        isOffered: true,
      });
      expect(mockedApi.put).toHaveBeenCalledWith('/procedures/executing/hc-1', {
        procedureId: 'p1',
        monthlyQuantity: 50,
        isOffered: true,
      });

      mockedApi.post.mockResolvedValueOnce({
        data: { executingHealthCenterId: 'hc-1', procedureId: 'p1' },
      });
      const autoDist = renderHook(() => useAutoDistributeQuotas(), { wrapper });
      await autoDist.result.current.mutateAsync({
        executingHealthCenterId: 'hc-1',
        procedureId: 'p1',
        totalCapacity: 100,
      });
      expect(mockedApi.post).toHaveBeenCalledWith('/procedures/quotas/distribute-auto', {
        executingHealthCenterId: 'hc-1',
        procedureId: 'p1',
        totalCapacity: 100,
      });

      mockedApi.put.mockResolvedValueOnce({
        data: { executingHealthCenterId: 'hc-1', procedureId: 'p1' },
      });
      const rebalance = renderHook(() => useRebalanceQuotas(), { wrapper });
      await rebalance.result.current.mutateAsync({
        executingHealthCenterId: 'hc-1',
        procedureId: 'p1',
        solicitingHealthCenterId: 'hc-2',
        monthlyQuota: 20,
      });
      expect(mockedApi.put).toHaveBeenCalledWith('/procedures/quotas/rebalance', {
        executingHealthCenterId: 'hc-1',
        procedureId: 'p1',
        solicitingHealthCenterId: 'hc-2',
        monthlyQuota: 20,
      });

      mockedApi.put.mockResolvedValueOnce({ data: { ok: true } });
      const updateGroupOffer = renderHook(() => useUpdateExecutingGroupOffer(), { wrapper });
      await updateGroupOffer.result.current.mutateAsync({
        healthCenterId: 'hc-1',
        procedureGroupId: 'g1',
        monthlyQuantity: 80,
      });
      expect(mockedApi.put).toHaveBeenCalledWith('/procedures/executing-group/hc-1', {
        procedureGroupId: 'g1',
        monthlyQuantity: 80,
      });

      mockedApi.post.mockResolvedValueOnce({ data: { synced: 10 } });
      const syncSisreg = renderHook(() => useSyncSisregCatalog(), { wrapper });
      await syncSisreg.result.current.mutateAsync({ cpf: '12345678901' });
      expect(mockedApi.post).toHaveBeenCalledWith('/sisreg/sync-catalog', { cpf: '12345678901' });

      mockedApi.post.mockResolvedValueOnce({ data: { success: true, dryRun: true } });
      const preview = renderHook(() => usePreviewReallocateIdleQuotas(), { wrapper });
      await preview.result.current.mutateAsync({
        executingHealthCenterId: 'hc-1',
        strategy: 'DEMAND_QUEUE',
      });
      expect(mockedApi.post).toHaveBeenCalledWith('/procedures/quotas/reallocate-idle/preview', {
        executingHealthCenterId: 'hc-1',
        strategy: 'DEMAND_QUEUE',
      });

      mockedApi.post.mockResolvedValueOnce({ data: { success: true, dryRun: false } });
      const execute = renderHook(() => useExecuteReallocateIdleQuotas(), { wrapper });
      await execute.result.current.mutateAsync({
        executingHealthCenterId: 'hc-1',
        procedureId: 'p1',
        justification: 'Rebalanceamento mensal',
      });
      expect(mockedApi.post).toHaveBeenCalledWith('/procedures/quotas/reallocate-idle', {
        executingHealthCenterId: 'hc-1',
        procedureId: 'p1',
        justification: 'Rebalanceamento mensal',
      });
      expect(spy).toHaveBeenCalledWith({ queryKey: ['reallocation-history', 'hc-1'] });
    });
  });
});
