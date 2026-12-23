import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getRecentFrontendErrors,
  initGlobalErrorTelemetry,
  isChunkLoadError,
  reportFrontendError,
  resetErrorTelemetryStateForTests,
} from '../errorTelemetry';
import { useAuthStore } from '../../store/useAuthStore';

describe('errorTelemetry', () => {
  beforeEach(() => {
    resetErrorTelemetryStateForTests();
    useAuthStore.setState({
      user: { id: 'u-1', name: 'Dra. Ana', email: 'ana@sinpep.gov.br' } as any,
      activeProfile: { id: 'p-1', name: 'Médico' } as any,
      activeHealthCenter: { id: 'hc-1', name: 'UBS Centro' } as any,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    resetErrorTelemetryStateForTests();
  });

  it('detects dynamic import and chunk load errors', () => {
    expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module: /assets/foo.js'))).toBe(true);
    expect(isChunkLoadError(new Error('ChunkLoadError: Loading chunk 42 failed'))).toBe(true);
    expect(isChunkLoadError(new Error('Regular runtime failure'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });

  it('normalizes Error, string, and object payloads and buffers recent reports', () => {
    const r1 = reportFrontendError(new TypeError('Falha de tipo'), {
      source: 'react-error-boundary',
      componentStack: 'at CreateRecord',
      extra: { step: 2 },
    });

    expect(r1.eventId).toMatch(/^ERR-/);
    expect(r1.source).toBe('react-error-boundary');
    expect(r1.name).toBe('TypeError');
    expect(r1.message).toBe('Falha de tipo');
    expect(r1.userId).toBe('u-1');
    expect(r1.profileName).toBe('Médico');
    expect(r1.healthCenterId).toBe('hc-1');
    expect(r1.componentStack).toBe('at CreateRecord');

    const r2 = reportFrontendError('Erro em string');
    expect(r2.name).toBe('Error');
    expect(r2.message).toBe('Erro em string');

    const r3 = reportFrontendError({ code: 500, detail: 'unexpected' });
    expect(r3.name).toBe('NonErrorRejection');
    expect(r3.message).toContain('"code":500');

    expect(getRecentFrontendErrors()).toHaveLength(3);
    expect(getRecentFrontendErrors()[0].eventId).toBe(r3.eventId);
  });

  it('deduplicates repeated identical errors when dispatching via fetch', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 202 }));

    reportFrontendError(new Error('Loop error'), { forceDispatch: true });
    reportFrontendError(new Error('Loop error'), { forceDispatch: true });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toContain('/telemetry/frontend-errors');
    expect(init?.method).toBe('POST');
    expect(init?.keepalive).toBe(true);
  });

  it('captures window error and unhandledrejection events via initGlobalErrorTelemetry', () => {
    const cleanup = initGlobalErrorTelemetry();
    // Second call is idempotent
    const noopCleanup = initGlobalErrorTelemetry();
    noopCleanup();

    window.dispatchEvent(
      new ErrorEvent('error', {
        message: 'Uncaught boom',
        error: new Error('Uncaught boom'),
        filename: 'app.js',
        lineno: 10,
        colno: 5,
      }),
    );

    const rejectionEvent = new Event('unhandledrejection') as PromiseRejectionEvent;
    Object.defineProperty(rejectionEvent, 'reason', { value: new Error('Async failure') });
    window.dispatchEvent(rejectionEvent);

    const reports = getRecentFrontendErrors();
    expect(reports.some((r) => r.source === 'window-error' && r.message === 'Uncaught boom')).toBe(true);
    expect(
      reports.some((r) => r.source === 'unhandled-rejection' && r.message === 'Async failure'),
    ).toBe(true);

    cleanup();
  });
});
