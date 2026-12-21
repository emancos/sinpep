import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const {
  mockAxiosGet,
  mockAxiosPost,
  mockAxiosPut,
  mockAxiosPatch,
  mockAxiosDelete,
  mockApiGet,
  mockQueryEsusOpenSearch,
} = vi.hoisted(() => ({
  mockAxiosGet: vi.fn(),
  mockAxiosPost: vi.fn(),
  mockAxiosPut: vi.fn(),
  mockAxiosPatch: vi.fn(),
  mockAxiosDelete: vi.fn(),
  mockApiGet: vi.fn(),
  mockQueryEsusOpenSearch: vi.fn(),
}));

vi.mock('axios', () => ({
  default: {
    get: mockAxiosGet,
    post: mockAxiosPost,
    put: mockAxiosPut,
    patch: mockAxiosPatch,
    delete: mockAxiosDelete,
  },
}));

vi.mock('../api', () => ({
  default: {
    get: mockApiGet,
  },
}));

vi.mock('../esusClient', () => ({
  queryEsusOpenSearch: mockQueryEsusOpenSearch,
}));

import { docsService } from '../docs';
import * as medicationsService from '../medications';
import * as roomsService from '../rooms';
import { reportsService } from '../reports';
import * as receptionService from '../reception';
import { useAuthStore } from '../../store/useAuthStore';

describe('docsService', () => {
  beforeEach(() => vi.clearAllMocks());

  it('lists flow docs and fetches encoded doc HTML', async () => {
    mockApiGet
      .mockResolvedValueOnce({ data: [{ slug: 'intro', title: 'Intro', category: 'Geral', summary: 'S', slideCount: 3 }] })
      .mockResolvedValueOnce({ data: '<html>doc</html>' });

    const list = await docsService.listFlowDocs();
    expect(list).toHaveLength(1);
    expect(mockApiGet).toHaveBeenCalledWith('/docs');

    const html = await docsService.getFlowDocHtml('fluxo oci/1');
    expect(html).toBe('<html>doc</html>');
    expect(mockApiGet).toHaveBeenCalledWith('/docs/fluxo%20oci%2F1', { responseType: 'text' });
  });
});

describe('medications service', () => {
  beforeEach(() => vi.clearAllMocks());

  it('covers CRUD, stats, toggle, delete, and import/sync endpoints', async () => {
    mockAxiosGet.mockResolvedValue({ data: { data: [], total: 0 } });
    mockAxiosPost.mockResolvedValue({ data: { success: true } });
    mockAxiosPut.mockResolvedValue({ data: { id: 'm1' } });
    mockAxiosPatch.mockResolvedValue({ data: { id: 'm1', isActive: false, status: 'INACTIVE' } });
    mockAxiosDelete.mockResolvedValue({ data: { success: true, id: 'm1' } });

    await medicationsService.getMedications({ search: 'dipirona', page: 1 }, 'tok');
    expect(mockAxiosGet).toHaveBeenCalledWith(expect.stringMatching(/\/medications$/), {
      params: { search: 'dipirona', page: 1 },
      headers: { Authorization: 'Bearer tok' },
    });

    await medicationsService.getMedicationStats('tok');
    expect(mockAxiosGet).toHaveBeenCalledWith(expect.stringMatching(/\/medications\/stats$/), {
      headers: { Authorization: 'Bearer tok' },
    });

    await medicationsService.getMedicationById('m1', 'tok');
    expect(mockAxiosGet).toHaveBeenCalledWith(expect.stringMatching(/\/medications\/m1$/), {
      headers: { Authorization: 'Bearer tok' },
    });

    await medicationsService.createMedication({ name: 'Dipirona' }, 'tok');
    expect(mockAxiosPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/medications$/),
      { name: 'Dipirona' },
      { headers: { Authorization: 'Bearer tok' } },
    );

    await medicationsService.updateMedication('m1', { name: 'Dipirona 500mg' }, 'tok');
    expect(mockAxiosPut).toHaveBeenCalledWith(
      expect.stringMatching(/\/medications\/m1$/),
      { name: 'Dipirona 500mg' },
      { headers: { Authorization: 'Bearer tok' } },
    );

    await medicationsService.toggleMedicationActive('m1', 'tok');
    expect(mockAxiosPatch).toHaveBeenCalledWith(
      expect.stringMatching(/\/medications\/m1\/toggle-active$/),
      {},
      { headers: { Authorization: 'Bearer tok' } },
    );

    await medicationsService.deleteMedication('m1', 'tok');
    expect(mockAxiosDelete).toHaveBeenCalledWith(expect.stringMatching(/\/medications\/m1$/), {
      headers: { Authorization: 'Bearer tok' },
    });

    const file = new File(['content'], 'cmed.json', { type: 'application/json' });
    const onProgress = vi.fn();

    await medicationsService.importMedicationsCmed(file, 'tok', onProgress);
    expect(mockAxiosPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/medications\/import-cmed$/),
      expect.any(FormData),
      expect.objectContaining({
        timeout: 300000,
        onUploadProgress: onProgress,
        headers: expect.objectContaining({
          Authorization: 'Bearer tok',
          'Content-Type': 'multipart/form-data',
        }),
      }),
    );

    await medicationsService.syncLocalMedicationsCmed('tok');
    expect(mockAxiosPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/medications\/sync-local-cmed$/),
      {},
      expect.objectContaining({ timeout: 300000 }),
    );

    await medicationsService.importMedicationsCsv(file, 'tok', onProgress);
    expect(mockAxiosPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/medications\/import-csv$/),
      expect.any(FormData),
      expect.objectContaining({ timeout: 300000 }),
    );

    await medicationsService.syncLocalMedicationsCsv('tok');
    expect(mockAxiosPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/medications\/sync-local-csv$/),
      {},
      expect.objectContaining({ timeout: 300000 }),
    );
  });
});

describe('rooms service', () => {
  beforeEach(() => vi.clearAllMocks());

  it('covers rooms CRUD and allocations', async () => {
    mockAxiosGet.mockResolvedValue({ data: [] });
    mockAxiosPost.mockResolvedValue({ data: { id: 'r1' } });
    mockAxiosPatch.mockResolvedValue({ data: { id: 'r1' } });
    mockAxiosDelete.mockResolvedValue({ data: { id: 'r1' } });

    await roomsService.getRooms({ search: 'Sala', activeOnly: true }, 'tok');
    expect(mockAxiosGet).toHaveBeenCalledWith(expect.stringMatching(/\/rooms$/), {
      params: { search: 'Sala', activeOnly: 'true' },
      headers: { Authorization: 'Bearer tok' },
    });

    await roomsService.getRooms({ activeOnly: false });
    expect(mockAxiosGet).toHaveBeenCalledWith(expect.stringMatching(/\/rooms$/), {
      params: { activeOnly: undefined },
      headers: undefined,
    });

    await roomsService.getRoom('r1', 'tok');
    await roomsService.createRoom({ name: 'Sala 1', number: '101' }, 'tok');
    await roomsService.updateRoom('r1', { floor: '2' }, 'tok');
    await roomsService.toggleRoomActive('r1', 'tok');
    await roomsService.deleteRoom('r1', 'tok');
    await roomsService.getRoomAllocations('2026-05-01', 'tok');
    await roomsService.getSpecialtyRoomAllocation('Cardiologia', '2026-05-01', 'tok');
    await roomsService.allocateRoom({ roomId: 'r1', specialtyName: 'Cardiologia', date: '2026-05-01' }, 'tok');
    await roomsService.deallocateRoom({ specialtyName: 'Cardiologia', date: '2026-05-01' }, 'tok');

    expect(mockAxiosGet).toHaveBeenCalledWith(expect.stringMatching(/\/rooms\/allocations$/), expect.any(Object));
    expect(mockAxiosGet).toHaveBeenCalledWith(
      expect.stringMatching(/\/rooms\/allocation-for-specialty$/),
      expect.objectContaining({ params: { specialtyName: 'Cardiologia', date: '2026-05-01' } }),
    );
    expect(mockAxiosPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/rooms\/allocate$/),
      { roomId: 'r1', specialtyName: 'Cardiologia', date: '2026-05-01' },
      expect.any(Object),
    );
    expect(mockAxiosPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/rooms\/deallocate$/),
      { specialtyName: 'Cardiologia', date: '2026-05-01' },
      expect.any(Object),
    );
  });
});

describe('reportsService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    useAuthStore.setState({ token: 'rep-tok' });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('calls all report endpoints with auth header', async () => {
    mockAxiosGet.mockResolvedValue({ data: { ok: true } });

    await reportsService.getEpidemiological();
    await reportsService.getOperational();
    await reportsService.getProcedures();
    await reportsService.getPharmacy();
    await reportsService.getRegulation({ month: '2026-04' });
    await reportsService.getSolicitor({ healthCenterId: 'hc1' });
    await reportsService.getUnitOperational({ unitId: 'u1' });
    await reportsService.getDoctorProduction({ doctorId: 'd1' });
    await reportsService.getReceptionAttendance({ date: '2026-04-01' });

    expect(mockAxiosGet).toHaveBeenCalledTimes(9);
    expect(mockAxiosGet).toHaveBeenCalledWith(
      expect.stringMatching(/\/reports\/epidemiological$/),
      { headers: { Authorization: 'Bearer rep-tok' } },
    );
    expect(mockAxiosGet).toHaveBeenCalledWith(
      expect.stringMatching(/\/reports\/reception-attendance$/),
      { headers: { Authorization: 'Bearer rep-tok' }, params: { date: '2026-04-01' } },
    );
  });

  it('exportReport downloads blob using content-disposition filename and falls back to defaultFilename', async () => {
    const createObjectURL = vi.fn(() => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    window.URL.createObjectURL = createObjectURL;
    window.URL.revokeObjectURL = revokeObjectURL;

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    mockAxiosGet.mockResolvedValueOnce({
      data: 'pdf-bytes',
      headers: { 'content-disposition': 'attachment; filename="relatorio-oficial.pdf"' },
    });

    await reportsService.exportReport('regulation', { format: 'pdf' }, 'fallback.pdf');
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(150);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    // Fallback when content-disposition is missing
    mockAxiosGet.mockResolvedValueOnce({
      data: 'csv-bytes',
      headers: {},
    });
    await reportsService.exportReport('operational', undefined, 'default.csv');
    expect(clickSpy).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(150);
    expect(revokeObjectURL).toHaveBeenCalledTimes(2);
  });
});

describe('reception service', () => {
  beforeEach(() => vi.clearAllMocks());

  it('fetches reception schedule with e-SUS hits and handles e-SUS errors/empty CNES', async () => {
    mockQueryEsusOpenSearch.mockResolvedValueOnce({ hits: { hits: [{ _id: 'h1' }] } });
    mockAxiosPost.mockResolvedValueOnce({ data: { Cardiologia: [] } });

    const res = await receptionService.getReceptionSchedule('2026-04-10', '123.456-7', 'tok');
    expect(res).toEqual({ Cardiologia: [] });
    expect(mockAxiosPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/reception\/schedule$/),
      { date: '2026-04-10', cnes: '123.456-7', includeMeta: false, esusHits: [{ _id: 'h1' }] },
      { headers: { Authorization: 'Bearer tok' } },
    );

    // Empty CNES skips OpenSearch call
    mockAxiosPost.mockResolvedValueOnce({
      data: { specialties: { Pediatria: [] }, meta: { executingUnit: null, specialtyMeta: {} } },
    });
    const withMeta = await receptionService.getReceptionScheduleWithMeta('2026-04-10', '', 'tok');
    expect(withMeta.specialties).toEqual({ Pediatria: [] });
    expect(mockQueryEsusOpenSearch).toHaveBeenCalledTimes(1);

    // OpenSearch failure logs warn & falls back to empty hits; plain response wraps into meta
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mockQueryEsusOpenSearch.mockRejectedValueOnce(new Error('timeout'));
    mockAxiosPost.mockResolvedValueOnce({ data: { Clinica: [{ id: 1 }] } });

    const fallback = await receptionService.getReceptionScheduleWithMeta('2026-04-10', '1234567', 'tok');
    expect(warnSpy).toHaveBeenCalled();
    expect(fallback).toEqual({
      specialties: { Clinica: [{ id: 1 }] },
      meta: { executingUnit: null, specialtyMeta: {} },
    });
    warnSpy.mockRestore();
  });

  it('covers enqueue, createPatientFromEsus, queue settings, and queue priority', async () => {
    mockAxiosPost.mockResolvedValue({ data: { ok: true } });
    mockAxiosGet.mockResolvedValue({ data: { rule: 'PRIORITY_FIRST' } });
    mockAxiosPatch.mockResolvedValue({ data: { updated: true } });

    await receptionService.enqueuePatient('p1', 'Cardiologia', '2026-04-10', 'sol1', {}, 'tok');
    expect(mockAxiosPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/reception\/enqueue$/),
      expect.objectContaining({ priority: 'CONVENCIONAL' }),
      { headers: { Authorization: 'Bearer tok' } },
    );

    await receptionService.createPatientFromEsus({ nome: 'Maria' }, 'tok');
    await receptionService.getQueueSettings('tok');
    await receptionService.updateQueueSettings('INTERLEAVED', 'tok');
    await receptionService.updateQueuePriority('q1', 'PRIORITARIO', 'tok');

    expect(mockAxiosGet).toHaveBeenCalledWith(
      expect.stringMatching(/\/reception\/queue-settings$/),
      { headers: { Authorization: 'Bearer tok' } },
    );
    expect(mockAxiosPatch).toHaveBeenCalledWith(
      expect.stringMatching(/\/reception\/queue-priority$/),
      { queueId: 'q1', priority: 'PRIORITARIO' },
      { headers: { Authorization: 'Bearer tok' } },
    );
  });
});
