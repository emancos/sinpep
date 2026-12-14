import { resolveRedisUrl, RedisIoAdapter } from './redis-io.adapter';

describe('RedisIoAdapter', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.REDIS_URL;
    delete process.env.REDIS_HOST;
    delete process.env.REDIS_PORT;
    delete process.env.REDIS_PASSWORD;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('returns null when neither REDIS_URL nor REDIS_HOST is configured', () => {
    expect(resolveRedisUrl({})).toBeNull();
  });

  it('prefers REDIS_URL when explicitly set', () => {
    expect(
      resolveRedisUrl({
        REDIS_URL: 'redis://sinpep_redis:6379',
        REDIS_HOST: 'ignored-host',
      }),
    ).toBe('redis://sinpep_redis:6379');
  });

  it('builds a Redis URL from REDIS_HOST, REDIS_PORT, and optional REDIS_PASSWORD', () => {
    expect(
      resolveRedisUrl({
        REDIS_HOST: 'sinpep_redis',
        REDIS_PORT: '6379',
      }),
    ).toBe('redis://sinpep_redis:6379');

    expect(
      resolveRedisUrl({
        REDIS_HOST: 'sinpep_redis',
        REDIS_PORT: '6380',
        REDIS_PASSWORD: 's3cr3t@pass',
      }),
    ).toBe('redis://:s3cr3t%40pass@sinpep_redis:6380');
  });

  it('falls back cleanly to in-memory mode when REDIS_URL is not set', async () => {
    const adapter = new RedisIoAdapter({} as any);
    const connected = await adapter.connectToRedis();
    expect(connected).toBe(false);
  });
});
