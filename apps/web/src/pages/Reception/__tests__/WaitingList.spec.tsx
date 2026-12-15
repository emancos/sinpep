import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WaitingList } from '../WaitingList';
import * as receptionService from '../../../services/reception';
import * as roomsService from '../../../services/rooms';

const mockUseCurrentDoctor = vi.fn();
let mockPermissions: string[] = [];

vi.mock('../../../services/reception', () => ({
  getReceptionSchedule: vi.fn(),
}));
vi.mock('../../../services/rooms', () => ({
  getRoomAllocations: vi.fn(),
}));
vi.mock('../../../hooks/useDoctors', () => ({
  useCurrentDoctor: () => mockUseCurrentDoctor(),
}));
vi.mock('../../../contexts/SocketContext', () => ({
  useSocket: () => ({ socket: null }),
}));
vi.mock('../../../store/useAuthStore', () => ({
  useAuthStore: (selector: any) => selector({ token: 'fake-token', permissions: mockPermissions }),
}));
vi.mock('../PriorityRuleSelector', () => ({
  PriorityRuleSelector: () => <div data-testid="priority-rule-selector" />,
}));

function renderWaitingList(url = '/reception/waiting-list?date=2026-06-15') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[url]}>
        <WaitingList />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('WaitingList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPermissions = [];
    mockUseCurrentDoctor.mockReturnValue({ data: null, isLoading: false });
    vi.mocked(roomsService.getRoomAllocations).mockResolvedValue([]);
    vi.mocked(receptionService.getReceptionSchedule).mockResolvedValue({
      'CONSULTA EM DERMATOLOGIA': [
        {
          queueId: 'q-2',
          pacienteNome: 'Paciente Tarde SINPeP',
          pacienteNuCns: '700000000000002',
          hrMarcacao: '14:00',
          isQueued: true,
          queueStatus: 'AGUARDANDO',
          attendanceOrder: 2,
          priority: 'CONVENCIONAL',
          source: 'SINPEP',
          patientId: 'pat-2',
        },
        {
          queueId: 'q-1',
          pacienteNome: 'Paciente Manhã e-SUS',
          pacienteNuCns: '700000000000001',
          hrMarcacao: '08:00',
          isQueued: true,
          queueStatus: 'AGUARDANDO',
          attendanceOrder: 1,
          priority: 'PRIORITARIO',
          source: 'ESUS',
          patientId: 'pat-1',
        },
        {
          queueId: 'q-3',
          pacienteNome: 'Paciente Não Enfileirado',
          pacienteNuCns: '700000000000003',
          hrMarcacao: '09:00',
          isQueued: false,
          source: 'ESUS',
        },
      ],
    } as any);
  });

  it('deve exibir apenas pacientes enfileirados ordenados por horário e exibir badges SINPeP e e-SUS', async () => {
    renderWaitingList();

    expect(await screen.findByText('Paciente Manhã e-SUS')).toBeInTheDocument();
    expect(screen.getByText('Paciente Tarde SINPeP')).toBeInTheDocument();
    expect(screen.queryByText('Paciente Não Enfileirado')).not.toBeInTheDocument();

    expect(screen.getByText('SINPeP')).toBeInTheDocument();
    expect(screen.getByText('e-SUS')).toBeInTheDocument();
    expect(screen.getByTestId('priority-rule-selector')).toBeInTheDocument();

    // Verifica ordem: 08:00 antes de 14:00
    const headings = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(headings.indexOf('Paciente Manhã e-SUS')).toBeLessThan(
      headings.indexOf('Paciente Tarde SINPeP'),
    );
  });

  it('deve exibir botão "Iniciar Atendimento" e ocultar seletor de regra quando usuário é médico autorizado', async () => {
    mockUseCurrentDoctor.mockReturnValue({
      isLoading: false,
      data: {
        id: 'doc-1',
        doctorProcedures: [{ procedure: { name: 'CONSULTA EM DERMATOLOGIA' } }],
        doctorSpecialties: [],
        doctorProcedureGroups: [],
      },
    });

    renderWaitingList();

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /iniciar atendimento/i }).length).toBe(2);
    });
    expect(screen.queryByTestId('priority-rule-selector')).not.toBeInTheDocument();
  });

  it('deve exibir botão "Iniciar Atendimento" para Administrador em ambiente de desenvolvimento', async () => {
    mockPermissions = ['admin:access'];

    renderWaitingList();

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /iniciar atendimento/i }).length).toBe(2);
    });
  });
});
