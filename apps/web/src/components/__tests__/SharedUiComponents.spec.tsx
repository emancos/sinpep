import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { Breadcrumb } from '../Breadcrumb';
import { TablePagination } from '../TablePagination';
import { RegulationSlaBadge, calculateRegulationSla } from '../RegulationSlaBadge';
import { AuthThumbnail } from '../AuthThumbnail';
import { ExtensionModal } from '../ExtensionModal';
import { ThemeToggle } from '../ThemeToggle';
import { useSecureBlobUrl } from '../../hooks/useSecureBlobUrl';
import { useSocket } from '../../contexts/SocketContext';
import { useTheme } from '../../contexts/ThemeContext';

vi.mock('../../hooks/useSecureBlobUrl', () => ({
  useSecureBlobUrl: vi.fn(),
}));

vi.mock('../../contexts/SocketContext', () => ({
  useSocket: vi.fn(),
}));

vi.mock('../../contexts/ThemeContext', () => ({
  useTheme: vi.fn(),
}));

describe('Shared UI Components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders Breadcrumb for home, known routes, regulation/new, UUID, sisreg code, and fallback', () => {
    const r1 = render(
      <MemoryRouter initialEntries={['/']}>
        <Breadcrumb />
      </MemoryRouter>,
    );
    expect(screen.getByText('Início')).toBeInTheDocument();
    r1.unmount();

    const r2 = render(
      <MemoryRouter initialEntries={['/regulation/new']}>
        <Breadcrumb />
      </MemoryRouter>,
    );
    expect(screen.getByText('Regulação')).toBeInTheDocument();
    expect(screen.getByText('Nova Solicitação')).toBeInTheDocument();
    r2.unmount();

    render(
      <MemoryRouter initialEntries={['/patients/12345678-1234-1234-1234-1234567890ab/987654/custom']}>
        <Breadcrumb />
      </MemoryRouter>,
    );
    expect(screen.getByText('Pacientes')).toBeInTheDocument();
    expect(screen.getByText('Detalhes')).toBeInTheDocument();
    expect(screen.getByText('#987654')).toBeInTheDocument();
    expect(screen.getByText('Custom')).toBeInTheDocument();
  });

  it('renders TablePagination across small/large totals and triggers callbacks', () => {
    const onPageChange = vi.fn();
    const onLimitChange = vi.fn();

    const { rerender } = render(
      <TablePagination page={1} limit={10} total={150} onPageChange={onPageChange} onLimitChange={onLimitChange} />,
    );
    expect(screen.getByText('150')).toBeInTheDocument();
    fireEvent.click(screen.getByText('2'));
    expect(onPageChange).toHaveBeenCalledWith(2);

    fireEvent.change(screen.getByRole('combobox'), { target: { value: '50' } });
    expect(onLimitChange).toHaveBeenCalledWith(50);

    // Middle page with two ellipses
    rerender(
      <TablePagination page={8} limit={10} total={150} onPageChange={onPageChange} onLimitChange={onLimitChange} />,
    );
    expect(screen.getAllByText('...').length).toBe(2);

    // Near end page
    rerender(
      <TablePagination page={14} limit={10} total={150} onPageChange={onPageChange} onLimitChange={onLimitChange} />,
    );
    expect(screen.getAllByText('...').length).toBe(1);

    // Total <= 10 hides selector
    rerender(
      <TablePagination page={1} limit={10} total={5} onPageChange={onPageChange} onLimitChange={onLimitChange} />,
    );
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('calculates SLA and renders RegulationSlaBadge for URGENCIA, PRIORITARIO, ELETIVO', () => {
    const now = new Date('2026-06-10T12:00:00Z').getTime();
    const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();

    expect(calculateRegulationSla(null, 'URGENCIA', 'PENDENTE_REGULACAO', now)).toBeNull();
    expect(calculateRegulationSla('invalid', 'URGENCIA', 'PENDENTE_REGULACAO', now)).toBeNull();
    expect(calculateRegulationSla(hoursAgo(10), 'URGENCIA', 'AGENDADO', now)).toBeNull();

    expect(calculateRegulationSla(hoursAgo(10), 'URGENCIA', 'PENDENTE_REGULACAO', now)?.level).toBe('OK');
    expect(calculateRegulationSla(hoursAgo(30), 'URGENCIA', 'PENDENTE_REGULACAO', now)?.level).toBe('WARNING');
    expect(calculateRegulationSla(hoursAgo(50), 'URGENCIA', 'PENDENTE_REGULACAO', now)?.level).toBe('CRITICAL');

    expect(calculateRegulationSla(hoursAgo(24 * 2), 'PRIORITARIO', 'PENDENTE_AGENDAMENTO', now)?.level).toBe('OK');
    expect(calculateRegulationSla(hoursAgo(24 * 5), 'PRIORITARIO', 'PENDENTE_AGENDAMENTO', now)?.level).toBe('WARNING');
    expect(calculateRegulationSla(hoursAgo(24 * 8), 'PRIORITARIO', 'PENDENTE_AGENDAMENTO', now)?.level).toBe('CRITICAL');

    expect(calculateRegulationSla(hoursAgo(24 * 10), 'ELETIVO', 'PENDENTE_REGULACAO', now)).toBeNull();
    expect(calculateRegulationSla(hoursAgo(24 * 35), 'ELETIVO', 'PENDENTE_REGULACAO', now)?.level).toBe('WARNING');
    expect(calculateRegulationSla(hoursAgo(24 * 65), 'ELETIVO', 'PENDENTE_REGULACAO', now)?.level).toBe('CRITICAL');

    const oldDate = new Date(Date.now() - 72 * 3600 * 1000).toISOString();
    const { rerender } = render(
      <RegulationSlaBadge createdAt={oldDate} priority="URGENCIA" status="PENDENTE_REGULACAO" />,
    );
    expect(screen.getByTitle(/Prazo alvo de SLA excedido/)).toBeInTheDocument();

    const warnDate = new Date(Date.now() - 30 * 3600 * 1000).toISOString();
    rerender(<RegulationSlaBadge createdAt={warnDate} priority="URGENCIA" status="PENDENTE_REGULACAO" />);
    expect(screen.getByTitle(/próxima do limite de SLA/)).toBeInTheDocument();
  });

  it('renders AuthThumbnail for pdf, loading, error, and loaded image', () => {
    vi.mocked(useSecureBlobUrl).mockReturnValue({ blobUrl: null, isLoading: false, error: null });
    const { rerender } = render(<AuthThumbnail url="/a.pdf" type="application/pdf" name="Doc" />);
    expect(document.querySelector('svg')).toBeInTheDocument();

    vi.mocked(useSecureBlobUrl).mockReturnValue({ blobUrl: null, isLoading: true, error: null });
    rerender(<AuthThumbnail url="/a.png" type="image/png" name="Img" />);
    expect(document.querySelector('.animate-spin')).toBeInTheDocument();

    vi.mocked(useSecureBlobUrl).mockReturnValue({ blobUrl: null, isLoading: false, error: new Error('fail') });
    rerender(<AuthThumbnail url="/a.png" type="image/png" name="Img" />);
    expect(screen.getByTitle('Não foi possível carregar a miniatura')).toBeInTheDocument();

    vi.mocked(useSecureBlobUrl).mockReturnValue({ blobUrl: 'blob:img', isLoading: false, error: null });
    rerender(<AuthThumbnail url="/a.png" type="image/png" name="Foto Exame" />);
    expect(screen.getByTitle('Foto Exame')).toBeInTheDocument();
  });

  it('opens ExtensionModal when extension is missing, downloads zips, and persists hideForever', () => {
    vi.useFakeTimers();
    vi.mocked(useSocket).mockReturnValue({ socket: null, isConnected: false, extensionInstalled: false });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(<ExtensionModal />);
    expect(screen.queryByText('Instalação da Extensão')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2100);
    });
    expect(screen.getByText('Instalação da Extensão')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Baixar para Chrome / Edge'));
    fireEvent.click(screen.getByText('Baixar para Firefox'));
    expect(clickSpy).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getAllByRole('button')[0]);
    expect(localStorage.getItem('hideExtensionModal')).toBe('true');
    expect(screen.queryByText('Instalação da Extensão')).not.toBeInTheDocument();

    clickSpy.mockRestore();
  });

  it('toggles theme in ThemeToggle', () => {
    const setTheme = vi.fn();
    vi.mocked(useTheme).mockReturnValue({ theme: 'dark', setTheme } as any);
    const { rerender } = render(<ThemeToggle />);
    fireEvent.click(screen.getByRole('button'));
    expect(setTheme).toHaveBeenCalledWith('light');

    vi.mocked(useTheme).mockReturnValue({ theme: 'light', setTheme } as any);
    rerender(<ThemeToggle />);
    fireEvent.click(screen.getByRole('button'));
    expect(setTheme).toHaveBeenCalledWith('dark');
  });
});
