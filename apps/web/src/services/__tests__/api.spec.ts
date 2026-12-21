import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';

const { mockToastWarning } = vi.hoisted(() => ({
  mockToastWarning: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    warning: mockToastWarning,
  },
}));

import api, { apiUrl, handleUnauthorizedSession } from '../api';
import { useAuthStore } from '../../store/useAuthStore';

describe('api service & interceptors', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    sessionStorage.clear();
    localStorage.clear();
    useAuthStore.setState({ token: null, user: null, isAuthenticated: false });

    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        pathname: '/patients',
        search: '?page=2',
        href: 'http://localhost/patients?page=2',
      },
    });
  });

  afterEach(() => {
    vi.advanceTimersByTime(5000);
    vi.useRealTimers();
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: originalLocation,
    });
  });

  it('configures api baseURL', () => {
    expect(api.defaults.baseURL).toBe(apiUrl);
  });

  it('attaches Bearer token in api request interceptor when missing, and preserves existing Authorization', () => {
    const reqHandler = (api.interceptors.request as any).handlers[0].fulfilled;

    useAuthStore.setState({ token: 'my-jwt' });
    const cfg1 = reqHandler({ headers: {} });
    expect(cfg1.headers.Authorization).toBe('Bearer my-jwt');

    const cfg2 = reqHandler({ headers: { Authorization: 'Basic abc' } });
    expect(cfg2.headers.Authorization).toBe('Basic abc');

    useAuthStore.setState({ token: null });
    const cfg3 = reqHandler({ headers: {} });
    expect(cfg3.headers.Authorization).toBeUndefined();
  });

  it('handleUnauthorizedSession saves redirect path, logs out, deduplicates toast, and redirects', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    const logoutSpy = vi.spyOn(useAuthStore.getState(), 'logout');

    handleUnauthorizedSession();

    expect(setItemSpy).toHaveBeenCalledWith('redirect_after_login', '/patients?page=2');
    expect(logoutSpy).toHaveBeenCalledTimes(1);
    expect(mockToastWarning).toHaveBeenCalledTimes(1);
    expect(window.location.href).toBe('/login');

    // Second call within 4000ms should not duplicate toast
    handleUnauthorizedSession();
    expect(mockToastWarning).toHaveBeenCalledTimes(1);

    // After 4000ms toast lock resets
    vi.advanceTimersByTime(4000);
    handleUnauthorizedSession();
    expect(mockToastWarning).toHaveBeenCalledTimes(2);
  });

  it('handleUnauthorizedSession skips saving redirect_after_login on auth routes and skips redirect on /login', () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: { pathname: '/login', search: '', href: 'http://localhost/login' },
    });

    handleUnauthorizedSession();
    expect(sessionStorage.getItem('redirect_after_login')).toBeNull();
    expect(window.location.href).toBe('http://localhost/login');

    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: { pathname: '/reset-password/abc', search: '', href: 'http://localhost/reset-password/abc' },
    });
    handleUnauthorizedSession();
    expect(sessionStorage.getItem('redirect_after_login')).toBeNull();
  });

  it('api response interceptor triggers 401 handler on protected routes and ignores auth routes and non-401s', async () => {
    const handler = (api.interceptors.response as any).handlers[0];
    expect(handler.fulfilled({ status: 200 })).toEqual({ status: 200 });

    const logoutSpy = vi.spyOn(useAuthStore.getState(), 'logout');

    // 401 on protected endpoint
    await expect(
      handler.rejected({ config: { url: '/patients' }, response: { status: 401 } }),
    ).rejects.toBeDefined();
    expect(logoutSpy).toHaveBeenCalledTimes(1);

    // 401 on /auth/login should NOT logout
    logoutSpy.mockClear();
    await expect(
      handler.rejected({ config: { url: '/auth/login' }, response: { status: 401 } }),
    ).rejects.toBeDefined();
    expect(logoutSpy).not.toHaveBeenCalled();

    // 500 on protected endpoint should NOT logout
    await expect(
      handler.rejected({ config: { url: '/patients' }, response: { status: 500 } }),
    ).rejects.toBeDefined();
    expect(logoutSpy).not.toHaveBeenCalled();
  });

  it('global axios response interceptor triggers 401 handler on protected routes and ignores auth routes', async () => {
    const handlers = (axios.interceptors.response as any).handlers.filter(Boolean);
    const handler = handlers[handlers.length - 1];
    expect(handler.fulfilled({ status: 200 })).toEqual({ status: 200 });

    const logoutSpy = vi.spyOn(useAuthStore.getState(), 'logout');

    await expect(
      handler.rejected({ config: { url: '/reports' }, response: { status: 401 } }),
    ).rejects.toBeDefined();
    expect(logoutSpy).toHaveBeenCalledTimes(1);

    logoutSpy.mockClear();
    await expect(
      handler.rejected({ config: { url: '/auth/forgot-password' }, response: { status: 401 } }),
    ).rejects.toBeDefined();
    expect(logoutSpy).not.toHaveBeenCalled();
  });
});
