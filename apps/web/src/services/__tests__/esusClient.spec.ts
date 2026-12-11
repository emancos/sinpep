import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockEsusPost, mockApiPost } = vi.hoisted(() => ({
  mockEsusPost: vi.fn(),
  mockApiPost: vi.fn(),
}));

vi.mock('axios', () => ({
  default: {
    create: vi.fn(() => ({
      post: mockEsusPost,
    })),
  },
}));

vi.mock('../api', () => ({
  default: {
    post: mockApiPost,
  },
}));

import {
  clearEsusCredentialsCache,
  getEphemeralEsusCredentials,
  queryEsusOpenSearch,
} from '../esusClient';
import { useAuthStore } from '../../store/useAuthStore';

describe('esusClient (ephemeral RAM credentials)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearEsusCredentialsCache();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('caches ephemeral credentials in RAM without writing to localStorage or sessionStorage', async () => {
    mockApiPost.mockResolvedValueOnce({
      data: {
        apiUrl: 'https://regulacao-api.saude.gov.br/regulacao-producao/_search',
        authorization: 'Basic dGVzdDp0ZXN0',
        expiresInMs: 300000,
      },
    });

    const first = await getEphemeralEsusCredentials('import');
    const second = await getEphemeralEsusCredentials('reception');

    expect(first.apiUrl).toBe('https://regulacao-api.saude.gov.br/regulacao-producao/_search');
    expect(second.authorization).toBe('Basic dGVzdDp0ZXN0');
    expect(mockApiPost).toHaveBeenCalledTimes(1);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('clears RAM credentials automatically on logout', async () => {
    useAuthStore.setState({ token: 'jwt-valid' } as any);

    mockApiPost
      .mockResolvedValueOnce({
        data: {
          apiUrl: 'https://regulacao-api.saude.gov.br/regulacao-producao/_search',
          authorization: 'Basic Zmlyc3Q=',
          expiresInMs: 300000,
        },
      })
      .mockResolvedValueOnce({
        data: {
          apiUrl: 'https://regulacao-api.saude.gov.br/regulacao-producao/_search',
          authorization: 'Basic c2Vjb25k',
          expiresInMs: 300000,
        },
      });

    const first = await getEphemeralEsusCredentials('import');
    expect(first.authorization).toBe('Basic Zmlyc3Q=');

    useAuthStore.getState().logout();

    const second = await getEphemeralEsusCredentials('import');
    expect(second.authorization).toBe('Basic c2Vjb25k');
    expect(mockApiPost).toHaveBeenCalledTimes(2);
  });

  it('queries OpenSearch directly with ephemeral Basic Authorization header', async () => {
    mockApiPost.mockResolvedValueOnce({
      data: {
        apiUrl: 'https://regulacao-api.saude.gov.br/regulacao-producao/_search',
        authorization: 'Basic dGVzdDp0ZXN0',
        expiresInMs: 300000,
      },
    });
    mockEsusPost.mockResolvedValueOnce({
      data: { hits: { total: { value: 2 }, hits: [{ _id: '1' }, { _id: '2' }] } },
    });

    const result = await queryEsusOpenSearch({ size: 2 }, 'schedules');

    expect(result.hits.hits).toHaveLength(2);
    expect(mockEsusPost).toHaveBeenCalledWith(
      'https://regulacao-api.saude.gov.br/regulacao-producao/_search',
      { size: 2 },
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Basic dGVzdDp0ZXN0',
        }),
      }),
    );
  });
});
