import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const {
  mockAxiosGet,
  mockAxiosPost,
  mockCnesGet,
  mockCnesInterceptors,
  mockApiGet,
  mockApiPost,
  mockQueryEsusOpenSearch,
} = vi.hoisted(() => {
  const interceptors: Array<(cfg: any) => any> = [];
  return {
    mockAxiosGet: vi.fn(),
    mockAxiosPost: vi.fn(),
    mockCnesGet: vi.fn(),
    mockCnesInterceptors: interceptors,
    mockApiGet: vi.fn(),
    mockApiPost: vi.fn(),
    mockQueryEsusOpenSearch: vi.fn(),
  };
});

vi.mock('axios', () => ({
  default: {
    get: mockAxiosGet,
    post: mockAxiosPost,
    create: vi.fn(() => ({
      get: mockCnesGet,
      interceptors: {
        request: {
          use: vi.fn((fn: (cfg: any) => any) => {
            mockCnesInterceptors.push(fn);
          }),
        },
      },
    })),
  },
}));

vi.mock('../api', () => ({
  default: {
    get: mockApiGet,
    post: mockApiPost,
  },
}));

vi.mock('../esusClient', () => ({
  queryEsusOpenSearch: mockQueryEsusOpenSearch,
}));

import { searchCids } from '../cids';
import { getEstabelecimentos, getProfissionais } from '../cnes';
import * as sisregService from '../sisreg';
import { fetchAddressByCep } from '../viacep';
import { esusImportService } from '../esusImport';
import { useAuthStore } from '../../store/useAuthStore';

describe('cids service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: 'cid-tok' });
  });

  it('searches CID-10 codes with Bearer token', async () => {
    mockAxiosGet.mockResolvedValueOnce({ data: [{ code: 'I10', description: 'Hipertensão' }] });
    const res = await searchCids('I10');
    expect(res).toEqual([{ code: 'I10', description: 'Hipertensão' }]);
    expect(mockAxiosGet).toHaveBeenCalledWith(expect.stringMatching(/\/cids$/), {
      params: { search: 'I10' },
      headers: { Authorization: 'Bearer cid-tok' },
    });
  });
});

describe('cnes service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: 'cnes-tok' });
  });

  it('attaches token via request interceptor and queries estabelecimentos/profissionais', async () => {
    expect(mockCnesInterceptors.length).toBeGreaterThan(0);
    const reqInterceptor = mockCnesInterceptors[0];
    expect(reqInterceptor({ headers: {} }).headers.Authorization).toBe('Bearer cnes-tok');

    useAuthStore.setState({ token: null });
    expect(reqInterceptor({ headers: {} }).headers.Authorization).toBeUndefined();

    mockCnesGet.mockResolvedValueOnce({ data: { data: [], page: 1, limit: 10, total: 0, pages: 0 } });
    await getEstabelecimentos({ cnes: '1234567' });
    expect(mockCnesGet).toHaveBeenCalledWith('/health-centers/cnes/search', {
      params: { cnes: '1234567' },
    });

    mockCnesGet.mockResolvedValueOnce({ data: { data: [], page: 1, limit: 10, total: 0, pages: 0 } });
    await getProfissionais({ nome: 'João' });
    expect(mockCnesGet).toHaveBeenCalledWith('/health-centers/cnes/professionals', {
      params: { nome: 'João' },
    });
  });
});

describe('sisreg service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({ token: 'sis-tok' });
    mockAxiosGet.mockResolvedValue({ data: { ok: true } });
    mockAxiosPost.mockResolvedValue({ data: { ok: true } });
  });

  it('calls all SISREG patient, procedures, centrais, items, vagas, and confirm endpoints', async () => {
    await sisregService.fetchPatientFromSisreg('12345678900');
    await sisregService.fetchProcedimentos('700000000000001');
    await sisregService.fetchCentrais('0301010072');
    await sisregService.fetchItensGrupo({ grupo: '1' });
    await sisregService.verificarVagas({ pa: '0301010072' });
    await sisregService.confirmarSolicitacao({ codigo: '99' });

    expect(mockAxiosGet).toHaveBeenCalledWith(expect.stringMatching(/\/sisreg\/patients\/12345678900$/), {
      headers: { Authorization: 'Bearer sis-tok' },
    });
    expect(mockAxiosGet).toHaveBeenCalledWith(expect.stringMatching(/\/sisreg\/procedimentos$/), {
      params: { cns: '700000000000001' },
      headers: { Authorization: 'Bearer sis-tok' },
    });
    expect(mockAxiosPost).toHaveBeenCalledWith(
      expect.stringMatching(/\/sisreg\/confirmar$/),
      { codigo: '99' },
      { headers: { Authorization: 'Bearer sis-tok' } },
    );
  });
});

describe('viacep service', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it('fetches address for valid CEP and normalizes missing fields', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        logradouro: 'Rua A',
        bairro: 'Centro',
        localidade: 'Campina Grande',
        uf: 'PB',
        ibge: '2504009',
      }),
    } as any);

    const addr = await fetchAddressByCep('58400-001');
    expect(globalThis.fetch).toHaveBeenCalledWith('https://viacep.com.br/ws/58400001/json/');
    expect(addr).toEqual({
      logradouro: 'Rua A',
      bairro: 'Centro',
      localidade: 'Campina Grande',
      uf: 'PB',
      ibge: '2504009',
    });

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({}),
    } as any);
    expect(await fetchAddressByCep('58400001')).toEqual({
      logradouro: '',
      bairro: '',
      localidade: '',
      uf: '',
      ibge: '',
    });
  });

  it('throws on invalid CEP format, HTTP failure, and ViaCEP erro responses', async () => {
    await expect(fetchAddressByCep('1234')).rejects.toThrow('Formato de CEP inválido');

    globalThis.fetch = vi.fn().mockResolvedValueOnce({ ok: false } as any);
    await expect(fetchAddressByCep('58400001')).rejects.toThrow('Falha na requisição de CEP');

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ erro: true }),
    } as any);
    await expect(fetchAddressByCep('58400001')).rejects.toThrow('CEP não encontrado');

    globalThis.fetch = vi.fn().mockResolvedValueOnce({
      ok: true,
      json: async () => ({ erro: 'true' }),
    } as any);
    await expect(fetchAddressByCep('58400001')).rejects.toThrow('CEP não encontrado');
  });
});

describe('esusImportService', () => {
  const sampleConfig = {
    defaultStartDate: '2026-01-01',
    defaultEndDate: '2026-01-31',
    cityCode: '250400',
    cityName: 'Campina Grande',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockApiGet.mockResolvedValue({ data: {} });
    mockApiPost.mockResolvedValue({ data: {} });
  });

  it('calls backend config, job lifecycle, and process-batch endpoints', async () => {
    await esusImportService.getConfig();
    await esusImportService.getJobs();
    await esusImportService.createJob({
      dateRangeStart: '2026-01-01',
      dateRangeEnd: '2026-01-31',
      totalRecordsFound: 100,
    });
    await esusImportService.processBatch({ jobId: 'j1', hits: [{ _id: '1', _source: {} }] });
    await esusImportService.completeJob('j1', { ok: true });
    await esusImportService.completeJob('j1');
    await esusImportService.failJob('j1', 'boom');

    expect(mockApiGet).toHaveBeenCalledWith('/regulation/esus-import/config');
    expect(mockApiPost).toHaveBeenCalledWith('/regulation/esus-import/jobs/j1/complete', { ok: true });
    expect(mockApiPost).toHaveBeenCalledWith('/regulation/esus-import/jobs/j1/complete', {});
    expect(mockApiPost).toHaveBeenCalledWith('/regulation/esus-import/jobs/j1/fail', {
      errorMessage: 'boom',
    });
  });

  it('fetchPreview builds OpenSearch queries for all dateField modes and computes stats', async () => {
    mockQueryEsusOpenSearch.mockResolvedValue({
      hits: { total: { value: 50 } },
      aggregations: {
        statuses: {
          buckets: [
            { key: 'Lista de Espera', doc_count: 10 },
            { key: 'Devolvida', doc_count: 5 },
            { key: 'Agendada', doc_count: 35 },
          ],
        },
        living: {
          buckets: [
            { key: true, doc_count: 45 },
            { key: false, doc_count: 5 },
          ],
        },
      },
    });

    const p1 = await esusImportService.fetchPreview(sampleConfig, '2026-01-01', '2026-01-31', 'dtSolicitacao');
    expect(p1.totalHits).toBe(50);
    expect(p1.livingCount).toBe(45);
    expect(p1.deceasedCount).toBe(5);
    expect(p1.eligibleRequestsCount).toBe(15);

    await esusImportService.fetchPreview(sampleConfig, '2026-01-01', '2026-01-31', 'dtMarcacao');
    await esusImportService.fetchPreview(sampleConfig, '2026-01-01', '2026-01-31', 'both');
    await esusImportService.fetchPreview(sampleConfig, '2026-01-01', '2026-01-31', 'all');

    expect(mockQueryEsusOpenSearch).toHaveBeenCalledTimes(4);
    expect(mockQueryEsusOpenSearch.mock.calls[1][0].query.range.dtMarcacao).toBeDefined();
    expect(mockQueryEsusOpenSearch.mock.calls[2][0].query.bool.should).toHaveLength(2);
    expect(mockQueryEsusOpenSearch.mock.calls[3][0].query).toEqual({ match_all: {} });
  });

  it('fetchBatch builds sort and search_after for each dateField mode', async () => {
    mockQueryEsusOpenSearch.mockResolvedValue({
      hits: { total: { value: 2 }, hits: [{ _id: '1' }, { _id: '2' }] },
    });

    const b1 = await esusImportService.fetchBatch(
      sampleConfig,
      '2026-01-01',
      '2026-01-31',
      'dtSolicitacao',
      100,
      ['2026-01-01', '123'],
    );
    expect(b1).toEqual({ hits: [{ _id: '1' }, { _id: '2' }], total: 2 });
    expect(mockQueryEsusOpenSearch.mock.calls[0][0].search_after).toEqual(['2026-01-01', '123']);

    await esusImportService.fetchBatch(sampleConfig, '2026-01-01', '2026-01-31', 'dtMarcacao');
    await esusImportService.fetchBatch(sampleConfig, '2026-01-01', '2026-01-31', 'both');

    expect(mockQueryEsusOpenSearch.mock.calls[1][0].sort[0]).toHaveProperty('dtMarcacao');
    expect(mockQueryEsusOpenSearch.mock.calls[2][0].sort).toEqual([{ coSolicitacao: { order: 'asc' } }]);
  });
});
