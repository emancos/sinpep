import { render, screen, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../ErrorBoundary';
import {
  getRecentFrontendErrors,
  resetErrorTelemetryStateForTests,
} from '../../services/errorTelemetry';

function ThrowingComponent({ error }: { error?: Error }) {
  if (error) {
    throw error;
  }
  return <div>Conteúdo carregado com sucesso</div>;
}

describe('ErrorBoundary', () => {
  let consoleErrorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    resetErrorTelemetryStateForTests();
    consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
    resetErrorTelemetryStateForTests();
  });

  it('renders children normally when no error is thrown', () => {
    render(
      <ErrorBoundary>
        <ThrowingComponent />
      </ErrorBoundary>,
    );

    expect(screen.getByText('Conteúdo carregado com sucesso')).toBeInTheDocument();
  });

  it('catches render errors, records telemetry with eventId, and allows retry', () => {
    const onReset = vi.fn();
    let shouldThrow = true;

    function ToggleThrow() {
      if (shouldThrow) {
        throw new Error('Falha inesperada na renderização');
      }
      return <div>Recuperado com sucesso</div>;
    }

    render(
      <ErrorBoundary variant="inline" onReset={onReset}>
        <ToggleThrow />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Ocorreu um erro inesperado')).toBeInTheDocument();
    expect(screen.getByText(/Falha inesperada na renderização/)).toBeInTheDocument();

    const reports = getRecentFrontendErrors();
    expect(reports).toHaveLength(1);
    expect(reports[0].source).toBe('react-error-boundary');
    expect(screen.getByText(reports[0].eventId)).toBeInTheDocument();

    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: /Tentar novamente/i }));

    expect(onReset).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Recuperado com sucesso')).toBeInTheDocument();
  });

  it('displays dedicated update message for dynamic chunk load errors', () => {
    render(
      <ErrorBoundary>
        <ThrowingComponent error={new Error('Failed to fetch dynamically imported module: /chunk.js')} />
      </ErrorBoundary>,
    );

    expect(screen.getByText('Nova versão do sistema disponível')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tentar novamente/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Recarregar página/i })).toBeInTheDocument();
  });

  it('automatically resets when resetKeys change', () => {
    const { rerender } = render(
      <ErrorBoundary resetKeys={['/route-a']}>
        <ThrowingComponent error={new Error('Erro na rota A')} />
      </ErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeInTheDocument();

    rerender(
      <ErrorBoundary resetKeys={['/route-b']}>
        <ThrowingComponent />
      </ErrorBoundary>,
    );

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText('Conteúdo carregado com sucesso')).toBeInTheDocument();
  });
});
