import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { SchedulesPage } from '../index';
import { useAuthStore } from '../../../store/useAuthStore';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../../hooks/useSchedules', () => ({
  useSchedules: () => ({
    data: [],
    isLoading: false,
    refetch: vi.fn(),
  }),
  useToggleScheduleActive: () => ({ mutateAsync: vi.fn() }),
  useDeleteSchedule: () => ({ mutateAsync: vi.fn() }),
}));

vi.mock('../../../contexts/ConfirmContext', () => ({
  useConfirm: () => vi.fn().mockResolvedValue(true),
}));

vi.mock('../ScheduleDetailsModal', () => ({
  ScheduleDetailsModal: () => null,
}));

vi.mock('../BlockDatesModal', () => ({
  BlockDatesModal: () => null,
}));

describe('SchedulesPage - Regras de Perfil e Botão Fila de Atendimento', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deve exibir o botão "Fila de Atendimento" exclusivamente para o perfil Médico e navegar para /reception', async () => {
    useAuthStore.setState({
      permissions: ['schedules:read'],
      activeProfile: { id: 'p-med', name: 'Médico' } as any,
    });

    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <SchedulesPage />
      </MemoryRouter>,
    );

    const queueBtn = screen.getByRole('button', { name: /fila de atendimento/i });
    expect(queueBtn).toBeInTheDocument();

    await user.click(queueBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/reception');
  });

  it('NÃO deve exibir o botão "Fila de Atendimento" para Recepcionista ou Administrador', () => {
    useAuthStore.setState({
      permissions: ['schedules:read', 'admin:access'],
      activeProfile: { id: 'p-admin', name: 'Administrador' } as any,
    });

    const { rerender } = render(
      <MemoryRouter>
        <SchedulesPage />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button', { name: /fila de atendimento/i })).not.toBeInTheDocument();

    useAuthStore.setState({
      permissions: ['schedules:read'],
      activeProfile: { id: 'p-rec', name: 'Recepcionista' } as any,
    });

    rerender(
      <MemoryRouter>
        <SchedulesPage />
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button', { name: /fila de atendimento/i })).not.toBeInTheDocument();
  });

  it('deve ocultar o filtro de escalas Inativas para o perfil Solicitante', () => {
    useAuthStore.setState({
      permissions: ['schedules:read'],
      activeProfile: { id: 'p-sol', name: 'Solicitante (UBS)' } as any,
    });

    render(
      <MemoryRouter>
        <SchedulesPage />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('button', { name: /inativas/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /fila de atendimento/i })).not.toBeInTheDocument();
  });
});
