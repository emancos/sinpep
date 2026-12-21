import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BlockDatesModal } from '../BlockDatesModal';
import { ScheduleDetailsModal } from '../ScheduleDetailsModal';
import { SchedulesPage } from '../index';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';
import type { Schedule } from '../../../hooks/useSchedules';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const mockConfirm = vi.fn();
vi.mock('../../../contexts/ConfirmContext', () => ({
  useConfirm: () => mockConfirm,
}));

const mockToast = {
  success: vi.fn(),
  error: vi.fn(),
};
vi.mock('sonner', () => ({
  toast: {
    success: (...args: any[]) => mockToast.success(...args),
    error: (...args: any[]) => mockToast.error(...args),
  },
}));

const mockUseSchedules = vi.fn();
const mockUseSchedule = vi.fn();
const mockToggleBlockDate = vi.fn();
const mockToggleScheduleActive = vi.fn();
const mockDeleteSchedule = vi.fn();
const mockRefetch = vi.fn();

vi.mock('../../../hooks/useSchedules', () => ({
  useSchedules: () => mockUseSchedules(),
  useSchedule: (...args: any[]) => mockUseSchedule(...args),
  useToggleBlockDate: () => ({ mutateAsync: mockToggleBlockDate, isPending: false }),
  useToggleScheduleActive: () => ({ mutateAsync: mockToggleScheduleActive, isPending: false }),
  useDeleteSchedule: () => ({ mutateAsync: mockDeleteSchedule, isPending: false }),
}));

const baseSchedule: Schedule = {
  id: 'sch-1',
  startDate: '2026-05-04', // Monday
  endDate: '2026-05-08',   // Friday
  startTime: '08:00',
  endTime: '12:00',
  daysOfWeek: ['SEGUNDA', 'QUARTA'],
  blockedDates: ['2026-05-06'],
  cbo: '225120',
  isActive: true,
  isLocalSchedule: true,
  autoSlotSplit: true,
  firstTimeQuantity: 5,
  returnQuantity: 3,
  regulatorReservedQuantity: 2,
  totalSlots: 10,
  bookedSlots: 4,
  availableSlots: 6,
  doctor: {
    id: 'doc-1',
    crm: '12345',
    user: { id: 'u-1', name: 'Dr. Roberto Silva' },
  },
  procedure: {
    id: 'proc-1',
    code: '0301010072',
    name: 'CONSULTA EM CARDIOLOGIA',
  },
  executingHealthCenter: {
    id: 'hc-1',
    name: 'Policlínica Central',
  },
} as any;

const inactiveSchedule: Schedule = {
  ...baseSchedule,
  id: 'sch-2',
  isActive: false,
  isLocalSchedule: false,
  autoSlotSplit: false,
  blockedDates: [],
  totalSlots: 5,
  bookedSlots: 0,
  availableSlots: 5,
  doctor: { id: 'doc-2', crm: '99999', user: { id: 'u-2', name: 'Dra. Paula Mendes' } },
  procedure: { id: 'proc-2', code: '0205020046', name: 'ULTRASSONOGRAFIA' },
  executingHealthCenter: { id: 'hc-2', name: 'UBS Norte' },
} as any;

describe('BlockDatesModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns null when closed', () => {
    const { container } = renderWithProviders(
      <BlockDatesModal schedule={baseSchedule} isOpen={false} onClose={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('lists matching dates in range, toggles block/unblock, and handles errors', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mockToggleBlockDate.mockResolvedValueOnce({}).mockResolvedValueOnce({});

    renderWithProviders(
      <BlockDatesModal schedule={baseSchedule} isOpen={true} onClose={onClose} />,
    );

    expect(screen.getByText('Bloquear Datas Pontuais / Feriados')).toBeInTheDocument();
    expect(screen.getByText('04/05/2026')).toBeInTheDocument();
    expect(screen.getByText('06/05/2026')).toBeInTheDocument();
    expect(screen.getByText('Atendimento Ativo')).toBeInTheDocument();
    expect(screen.getByText('Bloqueado / Feriado')).toBeInTheDocument();

    // Block active date
    await user.click(screen.getByRole('button', { name: 'Bloquear' }));
    await waitFor(() => {
      expect(mockToggleBlockDate).toHaveBeenCalledWith({ id: 'sch-1', date: '2026-05-04' });
      expect(mockToast.success).toHaveBeenCalledWith(expect.stringContaining('suspensa/bloqueada'));
    });

    // Unblock blocked date
    await user.click(screen.getByRole('button', { name: 'Liberar' }));
    await waitFor(() => {
      expect(mockToggleBlockDate).toHaveBeenCalledWith({ id: 'sch-1', date: '2026-05-06' });
      expect(mockToast.success).toHaveBeenCalledWith(expect.stringContaining('liberada'));
    });

    // Error case
    mockToggleBlockDate.mockRejectedValueOnce({ response: { data: { message: 'Conflito de agenda' } } });
    await user.click(screen.getByRole('button', { name: 'Bloquear' }));
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Conflito de agenda');
    });

    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('shows empty message when no dates match daysOfWeek in range', () => {
    const noMatchSchedule = { ...baseSchedule, startDate: '2026-05-05', endDate: '2026-05-05', daysOfWeek: ['DOMINGO'] };
    renderWithProviders(
      <BlockDatesModal schedule={noMatchSchedule} isOpen={true} onClose={vi.fn()} />,
    );
    expect(screen.getByText(/nenhuma data correspondente/i)).toBeInTheDocument();
  });
});

describe('ScheduleDetailsModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns null when closed and renders loading state', () => {
    mockUseSchedule.mockReturnValue({ data: undefined, isLoading: true });
    const { container, rerender } = renderWithProviders(
      <ScheduleDetailsModal schedule={baseSchedule} isOpen={false} onClose={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();

    rerender(<ScheduleDetailsModal schedule={baseSchedule} isOpen={true} onClose={vi.fn()} />);
    expect(screen.getByText('Carregando vagas e ocupação da escala...')).toBeInTheDocument();
  });

  it('renders slots with badges, patient/protocol info, and date filtering', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    mockUseSchedule.mockReturnValue({
      isLoading: false,
      data: {
        ...baseSchedule,
        slots: [
          {
            id: 'slot-1',
            date: '2026-05-04',
            time: '08:00',
            slotType: 'PRIMEIRA_VEZ',
            status: 'AGENDADO',
            patient: { name: 'Maria das Dores' },
            regulationRequest: { protocolNumber: 'REG-2026-001' },
          },
          {
            id: 'slot-2',
            date: '2026-05-04',
            time: '08:30',
            slotType: 'RETORNO',
            status: 'DISPONIVEL',
            patient: null,
          },
          {
            id: 'slot-3',
            date: '2026-05-06',
            time: '09:00',
            slotType: 'RESERVA_REGULADOR',
            status: 'BLOQUEADO',
            patient: null,
          },
          {
            id: 'slot-4',
            date: '2026-05-06',
            time: '09:30',
            slotType: 'PRIMEIRA_VEZ',
            status: 'CANCELADO',
            patient: null,
          },
        ],
      },
    });

    renderWithProviders(
      <ScheduleDetailsModal schedule={baseSchedule} isOpen={true} onClose={onClose} />,
    );

    expect(screen.getByText('Vagas & Detalhes da Escala')).toBeInTheDocument();
    expect(screen.getByText('Maria das Dores')).toBeInTheDocument();
    expect(screen.getByText(/REG-2026-001/)).toBeInTheDocument();
    expect(screen.getByText('Retorno')).toBeInTheDocument();
    expect(screen.getByText('Reserva Regulador')).toBeInTheDocument();
    expect(screen.getByText('Bloqueado')).toBeInTheDocument();
    expect(screen.getByText('Cancelado')).toBeInTheDocument();

    // Filter by second date
    await user.click(screen.getByRole('button', { name: /06\/05\/2026 \(2\)/i }));
    expect(screen.queryByText('Maria das Dores')).not.toBeInTheDocument();
    expect(screen.getByText('09:00')).toBeInTheDocument();

    // Back to all
    await user.click(screen.getByRole('button', { name: /todas \(4\)/i }));
    expect(screen.getByText('Maria das Dores')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('SchedulesPage - Expanded Flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({
      permissions: ['schedules:read', 'schedules:write', 'schedules:delete', 'admin:access'],
      activeProfile: { id: 'p-admin', name: 'Administrador' },
    });
    mockConfirm.mockResolvedValue(true);
    mockUseSchedules.mockReturnValue({
      data: [baseSchedule, inactiveSchedule],
      isLoading: false,
      refetch: mockRefetch,
    });
    mockUseSchedule.mockReturnValue({ data: { ...baseSchedule, slots: [] }, isLoading: false });
  });

  it('renders schedule list, filters by status & search, refreshes, and opens modals', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SchedulesPage />);

    expect(screen.getAllByText('Policlínica Central').length).toBeGreaterThan(0);
    expect(screen.getAllByText('UBS Norte').length).toBeGreaterThan(0);

    // Filter active only
    await user.click(screen.getByRole('button', { name: /^ativas \(1\)$/i }));
    expect(screen.getAllByText('Policlínica Central').length).toBeGreaterThan(0);
    expect(screen.queryByText('UBS Norte')).not.toBeInTheDocument();

    // Filter inactive only
    await user.click(screen.getByRole('button', { name: /inativas \(1\)/i }));
    expect(screen.getAllByText('UBS Norte').length).toBeGreaterThan(0);
    expect(screen.queryByText('Policlínica Central')).not.toBeInTheDocument();

    // Reset to all and search
    await user.click(screen.getByRole('button', { name: /todas \(2\)/i }));
    const search = screen.getByPlaceholderText(/buscar por unidade/i);
    await user.type(search, 'Cardiologia');
    expect(screen.getAllByText('Policlínica Central').length).toBeGreaterThan(0);
    expect(screen.queryByText('UBS Norte')).not.toBeInTheDocument();
    await user.clear(search);

    // Refetch
    await user.click(screen.getByTitle('Atualizar listagem'));
    expect(mockRefetch).toHaveBeenCalled();

    // Navigate to new and edit
    await user.click(screen.getByRole('button', { name: /nova escala/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/schedules/new');

    await user.click(screen.getAllByTitle('Editar Escala')[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/schedules/sch-1/edit');

    // Open details modal and close it
    await user.click(screen.getAllByTitle('Ver Vagas Ofertadas')[0]);
    expect(screen.getByText('Vagas & Detalhes da Escala')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fechar' }));

    // Open block dates modal and close it
    await user.click(screen.getAllByTitle('Bloquear Datas / Recesso')[0]);
    expect(screen.getByText('Bloquear Datas Pontuais / Feriados')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Fechar' }));
  });

  it('toggles active status and deletes schedules (with and without booked slots)', async () => {
    const user = userEvent.setup();
    mockToggleScheduleActive.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('fail'));
    mockDeleteSchedule.mockResolvedValueOnce({}).mockResolvedValueOnce({});

    renderWithProviders(<SchedulesPage />);

    // Toggle active success
    await user.click(screen.getAllByTitle('Desativar Escala')[0]);
    await waitFor(() => {
      expect(mockToggleScheduleActive).toHaveBeenCalledWith('sch-1');
      expect(mockToast.success).toHaveBeenCalledWith(expect.stringContaining('desativada'));
    });

    // Toggle active error
    await user.click(screen.getAllByTitle('Ativar Escala')[0]);
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Erro ao alternar status da agenda.');
    });

    // Delete schedule with booked slots
    const deleteBtns = screen.getAllByTitle('Excluir Escala');
    await user.click(deleteBtns[0]);
    await waitFor(() => {
      expect(mockDeleteSchedule).toHaveBeenCalledWith('sch-1');
      expect(mockToast.success).toHaveBeenCalledWith(expect.stringContaining('retornados para a regulação'));
    });

    // Delete schedule without booked slots
    await user.click(deleteBtns[1]);
    await waitFor(() => {
      expect(mockDeleteSchedule).toHaveBeenCalledWith('sch-2');
      expect(mockToast.success).toHaveBeenCalledWith('Escala excluída com sucesso.');
    });
  });
});
