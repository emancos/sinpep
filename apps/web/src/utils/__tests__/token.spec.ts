import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { getTokenPayload, isTokenExpired, getTokenRemainingTime } from '../token';

function createJwt(payload: Record<string, unknown>): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const json = JSON.stringify(payload);
  const utf8Bytes = new TextEncoder().encode(json);
  let binary = '';
  utf8Bytes.forEach((b) => (binary += String.fromCharCode(b)));
  const body = btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `${header}.${body}.signature`;
}

describe('token utilities', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-15T12:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('getTokenPayload', () => {
    it('returns null for null, undefined, non-string, or malformed tokens', () => {
      expect(getTokenPayload(null)).toBeNull();
      expect(getTokenPayload(undefined)).toBeNull();
      expect(getTokenPayload('')).toBeNull();
      expect(getTokenPayload('only.two')).toBeNull();
      expect(getTokenPayload('a.!.c')).toBeNull(); // length % 4 === 1 -> throws
      expect(getTokenPayload('a.bm90LWpzb24.c')).toBeNull(); // valid base64, invalid JSON
    });

    it('decodes valid JWT payload including UTF-8 characters and different base64url paddings', () => {
      const t1 = createJwt({ sub: '1', name: 'José Ação' });
      const t2 = createJwt({ sub: '12', name: 'Ana' });
      const t3 = createJwt({ sub: '123', name: 'Maria' });

      expect(getTokenPayload(t1)).toEqual({ sub: '1', name: 'José Ação' });
      expect(getTokenPayload(t2)).toEqual({ sub: '12', name: 'Ana' });
      expect(getTokenPayload(t3)).toEqual({ sub: '123', name: 'Maria' });
    });
  });

  describe('isTokenExpired', () => {
    it('returns true for missing, invalid, or exp-less tokens', () => {
      expect(isTokenExpired(null)).toBe(true);
      expect(isTokenExpired(undefined)).toBe(true);
      expect(isTokenExpired('bad')).toBe(true);
      expect(isTokenExpired(createJwt({ sub: '1' }))).toBe(true);
    });

    it('checks expiration respecting marginSeconds', () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const validToken = createJwt({ exp: nowSec + 60 });
      const insideMarginToken = createJwt({ exp: nowSec + 5 });
      const expiredToken = createJwt({ exp: nowSec - 10 });

      expect(isTokenExpired(validToken)).toBe(false);
      expect(isTokenExpired(insideMarginToken)).toBe(true);
      expect(isTokenExpired(insideMarginToken, 0)).toBe(false);
      expect(isTokenExpired(expiredToken)).toBe(true);
    });
  });

  describe('getTokenRemainingTime', () => {
    it('returns 0 for missing, invalid, exp-less, or expired tokens', () => {
      const nowSec = Math.floor(Date.now() / 1000);
      expect(getTokenRemainingTime(null)).toBe(0);
      expect(getTokenRemainingTime('bad')).toBe(0);
      expect(getTokenRemainingTime(createJwt({ sub: '1' }))).toBe(0);
      expect(getTokenRemainingTime(createJwt({ exp: nowSec - 5 }))).toBe(0);
    });

    it('returns remaining milliseconds for a valid future token', () => {
      const nowSec = Math.floor(Date.now() / 1000);
      const token = createJwt({ exp: nowSec + 120 });
      expect(getTokenRemainingTime(token)).toBe(120_000);
    });
  });
});
