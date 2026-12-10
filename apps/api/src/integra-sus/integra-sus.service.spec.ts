import axios from 'axios';
import { IntegraSusService } from './integra-sus.service';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('IntegraSusService', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = {
      ...originalEnv,
      INTEGRA_SUS_URL: 'https://integra-sus.example.test',
      SAUDE_API_CLIENT_ID: 'test-client-id',
      SAUDE_API_CLIENT_SECRET: 'test-client-secret',
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('parseExpiresInMs', () => {
    const service = new IntegraSusService();

    it('parses duration strings like "1h", "30m", "45s", "2d", "500ms"', () => {
      expect(service.parseExpiresInMs('1h')).toBe(3600000);
      expect(service.parseExpiresInMs('30m')).toBe(1800000);
      expect(service.parseExpiresInMs('45s')).toBe(45000);
      expect(service.parseExpiresInMs('2d')).toBe(172800000);
      expect(service.parseExpiresInMs('500ms')).toBe(500);
    });

    it('parses numeric seconds and numeric strings', () => {
      expect(service.parseExpiresInMs(3600)).toBe(3600000);
      expect(service.parseExpiresInMs('1800')).toBe(1800000);
    });

    it('falls back to 1 hour on invalid or missing values', () => {
      expect(service.parseExpiresInMs(undefined)).toBe(3600000);
      expect(service.parseExpiresInMs(null)).toBe(3600000);
      expect(service.parseExpiresInMs('invalid')).toBe(3600000);
      expect(service.parseExpiresInMs(0)).toBe(3600000);
      expect(service.parseExpiresInMs(-10)).toBe(3600000);
    });
  });

  describe('getAuthToken caching', () => {
    it('reuses cached token when API returns string expires_in like "1h"', async () => {
      const service = new IntegraSusService();
      mockedAxios.post.mockResolvedValueOnce({
        status: 201,
        data: { access_token: 'jwt-token-abc', expires_in: '1h' },
      } as any);

      const first = await service.getAuthToken();
      const second = await service.getAuthToken();

      expect(first).toBe('jwt-token-abc');
      expect(second).toBe('jwt-token-abc');
      expect(mockedAxios.post).toHaveBeenCalledTimes(1);
    });
  });
});
