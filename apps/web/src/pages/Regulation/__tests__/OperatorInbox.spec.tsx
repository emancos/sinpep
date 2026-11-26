import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { OperatorInbox } from '../OperatorInbox';

const mockUseRegulationInbox = vi.fn();

vi.mock('../../../hooks/useRegulation', () => ({
  useRegulationInbox: (...args: any[]) => mockUseRegulationInbox(...args),
  useRegulationMyScope: () => ({
    data: { isMunicipalRegulator: true, offeredProceduresCount: 12 },
  }),
  useCancelRegulationSchedule: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock('../../../hooks/useHealthCenters', () => ({
  useHealthCenters: () => ({
    data: {
      data: [{ id: 'hc-1', name: 'UBS Centro Fictícia' }],
    },
  }),
}));

vi.mock('../../../store/useAuthStore', () => ({
  useAuthStore: (selector: any) =>
    selector({
      permissions: ['regulation-operator:read', 'admin:access'],
      activeProfile: { id: 'p-1', name: 'Regulador (Central de Regulação)' },
      activeHealthCenter: { id: 'hc-exec', name: 'Policlínica Fictícia' },
      availableHealthCenters: [],
    }),
}));

vi.mock('../EvaluateRegulationModal', () => ({
  EvaluateRegulationModal: () => null,
}));
vi.mock('../ScheduleRegulationModal', () => ({
  ScheduleRegulationModal: () => null,
}));
vi.mock('../RequestDetailsModal', () => ({
  RequestDetailsModal: () => null,
}));
vi.mock('../BookSlotModal', () => ({
  BookSlotModal: () => null,
}));
vi.mock('../RegulationRequestPrintModal', () => ({
  RegulationRequestPrintModal: () => null,
}));
vi.mock('../../../components/SwitchHealthCenterModal', () => ({
  SwitchHealthCenterModal: () => null,
}));

describe('OperatorInbox', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseRegulationInbox.mockReturnValue({
      isLoading: false,
      refetch: vi.fn(),
      data: {
        total: 1,
        counts: {
          all: 10,
          toEvaluate: 4,
          toSchedule: 3,
          scheduled: 2,
          returned: 1,
          denied: 0,
        },
        data: [
          {
            id: 'req-1',
            protocolNumber: 'REG-2026-0001',
            status: 'PENDENTE_REGULACAO',
            priority: 'URGENCIA',
            type: 'CONSULTA',
            createdAt: '2026-06-15T10:00:00.000Z',
            patient: {
              id: 'pat-1',
              name: 'Paciente Fictício Alfa',
              cpf: '11122233344',
              cns: '700000000000001',
            },
            procedure: {
              id: 'proc-1',
              name: 'Consulta em Dermatologia',
              code: '0301010072',
            },
            requestingHealthCenter: {
              id: 'hc-1',
              name: 'UBS Centro Fictícia',
            },
          },
        ],
      },
    });
  });

  it('deve renderizar a fila de regulação com contadores, protocolo e paciente', () => {
    render(
      <MemoryRouter>
        <OperatorInbox />
      </MemoryRouter>,
    );

    expect(screen.getByText('Fila de Regulação & Agendamento')).toBeInTheDocument();
    expect(screen.getByText('Central de Regulação Geral: Escopo Municipal Irrestrito')).toBeInTheDocument();
    expect(screen.getAllByText('REG-2026-0001').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Paciente Fictício Alfa').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Consulta em Dermatologia').length).toBeGreaterThan(0);
  });

  it('deve atualizar o filtro de status ao clicar no card "Pendente Avaliação"', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <OperatorInbox />
      </MemoryRouter>,
    );

    await user.click(screen.getByText('Pendente Avaliação'));

    const lastCallArgs = mockUseRegulationInbox.mock.calls.at(-1)?.[0];
    expect(lastCallArgs).toEqual(
      expect.objectContaining({
        status: 'PENDENTE_REGULACAO',
      }),
    );
  });
});
