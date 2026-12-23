import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, Check, Copy, Home, RefreshCw, RotateCcw } from 'lucide-react';
import {
  isChunkLoadError,
  reportFrontendError,
  type FrontendErrorReport,
} from '../services/errorTelemetry';

export interface ErrorBoundaryProps {
  children: ReactNode;
  variant?: 'fullscreen' | 'inline';
  resetKeys?: unknown[];
  onReset?: () => void;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  report: FrontendErrorReport | null;
  copiedEventId: boolean;
}

function haveResetKeysChanged(prevKeys?: unknown[], nextKeys?: unknown[]): boolean {
  if (!prevKeys && !nextKeys) return false;
  if (!prevKeys || !nextKeys) return true;
  if (prevKeys.length !== nextKeys.length) return true;
  return prevKeys.some((item, index) => !Object.is(item, nextKeys[index]));
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    error: null,
    report: null,
    copiedEventId: false,
  };

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      error,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    const report = reportFrontendError(error, {
      source: 'react-error-boundary',
      componentStack: errorInfo.componentStack || undefined,
    });
    this.setState({ report });
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (
      this.state.hasError &&
      haveResetKeysChanged(prevProps.resetKeys, this.props.resetKeys)
    ) {
      this.handleReset();
    }
  }

  handleReset = (): void => {
    this.setState({
      hasError: false,
      error: null,
      report: null,
      copiedEventId: false,
    });
    this.props.onReset?.();
  };

  handleReload = (): void => {
    window.location.reload();
  };

  handleGoHome = (): void => {
    this.handleReset();
    window.location.assign('/');
  };

  handleCopyEventId = async (): Promise<void> => {
    const eventId = this.state.report?.eventId;
    if (!eventId || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(eventId);
      this.setState({ copiedEventId: true });
      setTimeout(() => {
        this.setState({ copiedEventId: false });
      }, 2500);
    } catch {
      // Clipboard indisponível
    }
  };

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.props.fallback) {
      return this.props.fallback;
    }

    const { variant = 'fullscreen' } = this.props;
    const { error, report, copiedEventId } = this.state;
    const chunkError = isChunkLoadError(error);

    const containerClass =
      variant === 'fullscreen'
        ? 'min-h-screen w-full flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4'
        : 'w-full min-h-[360px] flex items-center justify-center p-4';

    return (
      <div className={containerClass} role="alert" aria-live="assertive">
        <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-lg p-6 sm:p-8 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-full bg-red-100 dark:bg-red-900/30 flex items-center justify-center text-red-600 dark:text-red-400">
            <AlertTriangle className="w-7 h-7" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {chunkError
                ? 'Nova versão do sistema disponível'
                : 'Ocorreu um erro inesperado'}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {chunkError
                ? 'O sistema foi atualizado recentemente e alguns arquivos desta tela mudaram. Recarregue a página para continuar normalmente.'
                : 'Não foi possível renderizar esta tela. O incidente foi registrado automaticamente para análise técnica.'}
            </p>
          </div>

          {report?.eventId && (
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
              <span>Protocolo:</span>
              <code className="font-mono font-semibold">{report.eventId}</code>
              <button
                type="button"
                onClick={() => void this.handleCopyEventId()}
                className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                title="Copiar protocolo do erro"
                aria-label="Copiar protocolo do erro"
              >
                {copiedEventId ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {!chunkError && (
              <button
                type="button"
                onClick={this.handleReset}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Tentar novamente
              </button>
            )}

            <button
              type="button"
              onClick={this.handleReload}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold shadow-sm transition-colors cursor-pointer ${
                chunkError
                  ? 'bg-blue-600 hover:bg-blue-700 text-white'
                  : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100'
              }`}
            >
              <RefreshCw className="w-4 h-4" />
              Recarregar página
            </button>

            <button
              type="button"
              onClick={this.handleGoHome}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-sm font-medium transition-colors cursor-pointer"
            >
              <Home className="w-4 h-4" />
              Voltar ao início
            </button>
          </div>

          {error?.message && (
            <details className="text-left bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 rounded-lg p-3">
              <summary className="text-xs font-medium text-slate-500 dark:text-slate-400 cursor-pointer select-none">
                Detalhes técnicos
              </summary>
              <p className="mt-2 text-xs font-mono text-red-600 dark:text-red-400 break-words">
                {error.name}: {error.message}
              </p>
            </details>
          )}
        </div>
      </div>
    );
  }
}
