import { APP_VERSION } from '../config/version';
import { useAuthStore } from '../store/useAuthStore';
import { apiUrl } from './api';

export type FrontendErrorSource =
  | 'react-error-boundary'
  | 'window-error'
  | 'unhandled-rejection'
  | 'manual';

export interface FrontendErrorReport {
  eventId: string;
  source: FrontendErrorSource;
  name: string;
  message: string;
  stack?: string;
  componentStack?: string;
  route: string;
  appVersion: string;
  userAgent: string;
  timestamp: string;
  userId?: string;
  profileName?: string;
  healthCenterId?: string;
  extra?: Record<string, unknown>;
}

const MAX_STACK_LENGTH = 4000;
const MAX_COMPONENT_STACK_LENGTH = 2000;
const MAX_MESSAGE_LENGTH = 1000;
const DEDUPE_WINDOW_MS = 10_000;
const MAX_REPORTS_PER_SESSION = 30;
const MAX_BUFFER_SIZE = 20;

const recentFingerprints = new Map<string, number>();
const recentReports: FrontendErrorReport[] = [];
let sessionReportCount = 0;
let isGlobalTelemetryInstalled = false;

function truncate(value: string | undefined, maxLength: number): string | undefined {
  if (!value) return undefined;
  return value.length > maxLength ? `${value.slice(0, maxLength - 3)}...` : value;
}

export function generateErrorEventId(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `ERR-${ts}-${rand}`;
}

export function isChunkLoadError(error: unknown): boolean {
  const msg =
    error instanceof Error
      ? `${error.name} ${error.message}`
      : typeof error === 'string'
        ? error
        : '';
  return /ChunkLoadError|Loading chunk \d+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i.test(
    msg,
  );
}

function normalizeError(error: unknown): { name: string; message: string; stack?: string } {
  if (error instanceof Error) {
    return {
      name: truncate(error.name || 'Error', 160) || 'Error',
      message: truncate(error.message || 'Erro desconhecido', MAX_MESSAGE_LENGTH) || 'Erro desconhecido',
      stack: truncate(error.stack, MAX_STACK_LENGTH),
    };
  }

  if (typeof error === 'string') {
    return {
      name: 'Error',
      message: truncate(error, MAX_MESSAGE_LENGTH) || 'Erro desconhecido',
    };
  }

  try {
    return {
      name: 'NonErrorRejection',
      message: truncate(JSON.stringify(error), MAX_MESSAGE_LENGTH) || 'Erro desconhecido',
    };
  } catch {
    return {
      name: 'NonErrorRejection',
      message: 'Erro não serializável capturado no frontend',
    };
  }
}

function getTelemetryEndpoint(): string {
  const customUrl = (import.meta.env.VITE_ERROR_TELEMETRY_URL as string | undefined)?.trim();
  if (customUrl) {
    return customUrl;
  }
  return `${apiUrl.replace(/\/+$/, '')}/telemetry/frontend-errors`;
}

function dispatchReport(report: FrontendErrorReport): void {
  if (import.meta.env.MODE === 'test' && !import.meta.env.VITE_ENABLE_TEST_TELEMETRY) {
    return;
  }

  const endpoint = getTelemetryEndpoint();
  const body = JSON.stringify(report);

  try {
    if (typeof fetch === 'function') {
      void fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body,
        keepalive: true,
      }).catch(() => {
        // Telemetria nunca deve interromper ou gerar novos erros no cliente
      });
    }
  } catch {
    // Silencioso por design
  }
}

export function reportFrontendError(
  error: unknown,
  options?: {
    source?: FrontendErrorSource;
    componentStack?: string;
    extra?: Record<string, unknown>;
    forceDispatch?: boolean;
  },
): FrontendErrorReport {
  const source: FrontendErrorSource = options?.source ?? 'manual';
  const normalized = normalizeError(error);
  const route =
    typeof window !== 'undefined'
      ? `${window.location.pathname}${window.location.search}`
      : '/';

  const authState = useAuthStore.getState();

  const report: FrontendErrorReport = {
    eventId: generateErrorEventId(),
    source,
    name: normalized.name,
    message: normalized.message,
    stack: normalized.stack,
    componentStack: truncate(options?.componentStack, MAX_COMPONENT_STACK_LENGTH),
    route: truncate(route, 500) || '/',
    appVersion: APP_VERSION,
    userAgent:
      typeof navigator !== 'undefined' ? truncate(navigator.userAgent, 500) || 'unknown' : 'unknown',
    timestamp: new Date().toISOString(),
    userId: authState.user?.id,
    profileName: authState.activeProfile?.name,
    healthCenterId: authState.activeHealthCenter?.id,
    extra: options?.extra,
  };

  recentReports.unshift(report);
  if (recentReports.length > MAX_BUFFER_SIZE) {
    recentReports.length = MAX_BUFFER_SIZE;
  }

  const fingerprint = `${source}::${report.name}::${report.message}::${report.route}`;
  const now = Date.now();
  const lastSeen = recentFingerprints.get(fingerprint);

  const isDuplicate = lastSeen !== undefined && now - lastSeen < DEDUPE_WINDOW_MS;
  const reachedCap = sessionReportCount >= MAX_REPORTS_PER_SESSION;

  if (!isDuplicate && !reachedCap) {
    recentFingerprints.set(fingerprint, now);
    sessionReportCount += 1;

    if (options?.forceDispatch) {
      try {
        if (typeof fetch === 'function') {
          void fetch(getTelemetryEndpoint(), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(report),
            keepalive: true,
          }).catch(() => {});
        }
      } catch {
        // Silencioso
      }
    } else {
      dispatchReport(report);
    }
  }

  return report;
}

export function getRecentFrontendErrors(): readonly FrontendErrorReport[] {
  return recentReports;
}

export function resetErrorTelemetryStateForTests(): void {
  recentFingerprints.clear();
  recentReports.length = 0;
  sessionReportCount = 0;
  isGlobalTelemetryInstalled = false;
}

/**
 * Registra listeners globais de erro (window.error e unhandledrejection) de forma idempotente.
 * Retorna uma função de cleanup para teardown em testes.
 */
export function initGlobalErrorTelemetry(): () => void {
  if (typeof window === 'undefined' || isGlobalTelemetryInstalled) {
    return () => {};
  }

  isGlobalTelemetryInstalled = true;

  const onWindowError = (event: ErrorEvent) => {
    const err = event.error || new Error(event.message || 'Erro de execução não tratado');
    reportFrontendError(err, {
      source: 'window-error',
      extra: {
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
      },
    });
  };

  const onUnhandledRejection = (event: PromiseRejectionEvent) => {
    reportFrontendError(event.reason ?? new Error('Promise rejeitada sem tratamento'), {
      source: 'unhandled-rejection',
    });
  };

  window.addEventListener('error', onWindowError);
  window.addEventListener('unhandledrejection', onUnhandledRejection);

  return () => {
    window.removeEventListener('error', onWindowError);
    window.removeEventListener('unhandledrejection', onUnhandledRejection);
    isGlobalTelemetryInstalled = false;
  };
}
