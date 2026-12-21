import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';
import { WaitingListPage } from '../WaitingListPage';
import { AutoSchedulingRulesPage } from '../AutoSchedulingRulesPage';
import { AutoSchedulingSimulationModal } from '../AutoSchedulingSimulationModal';
import { BookSlotModal } from '../BookSlotModal';
import { ScheduleRegulationModal } from '../ScheduleRegulationModal';

const mockUseWaitingList = vi.fn();
const mockUseAutoSchedulingRules = vi.fn();
const mockCreateRule = vi.fn();
const mockUpdateRule = vi.fn();
const mockDeleteRule = vi.fn();
const mockSimulate = vi.fn();
const mockExecute = vi.fn();
const mockUseAvailableSlots = vi.fn();
const mockBookSlot = vi.fn();
const mockScheduleRequest = vi.fn();
const mockUseRegulationQuotas = vi.fn();

vi.mock('../../../hooks/useAutoScheduling', () => ({
  useWaitingList: (...args: any[]) => mockUseWaitingList(...args),
  useAutoSchedulingRules: () => mockUseAutoSchedulingRules(),
  useCreateAutoSchedulingRule: () => ({ mutateAsync: mockCreateRule, isPending: false }),
  useUpdateAutoSchedulingRule: () => ({ mutateAsync: mockUpdateRule, isPending: false }),
  useDeleteAutoSchedulingRule: () => ({ mutateAsync: mockDeleteRule, isPending: false }),
  useSimulateAutoScheduling: () => mockSimulate(),
  useExecuteAutoScheduling: () => ({ mutateAsync: mockExecute, isPending: false }),
}));

vi.mock('../../../hooks/useProcedures', () => ({
  useProcedures: () => ({
    data: { data: [{ id: 'proc-1', code: '0301010072', name: 'Consulta Cardiologia' }] },
  }),
  useProcedureGroups: () => ({
    data: [{ id: 'grp-1', name: 'Tomografia' }],
  }),
}));

vi.mock('../../../hooks/useHealthCenters', () => ({
  useHealthCenters: () => ({
    data: {
      data: [
        { id: 'hc-1', name: 'UBS Central', cnes: '1234567' },
        { id: 'hc-2', name: 'Policlínica Municipal', cnes: '7654321' },
      ],
    },
  }),
}));

vi.mock('../../../hooks/useSchedules', () => ({
  useAvailableSlots: (...args: any[]) => mockUseAvailableSlots(...args),
  useBookSlot: () => ({ mutateAsync: mockBookSlot, isPending: false }),
}));

vi.mock('../../../hooks/useRegulation', () => ({
  useScheduleRegulationRequest: () => ({ mutateAsync: mockScheduleRequest, isPending: false }),
  useRegulationQuotas: (...args: any[]) => mockUseRegulationQuotas(...args),
}));

vi.mock('../RegulationRequestPrintModal', () => ({
  RegulationRequestPrintModal: ({ isOpen }: any) => (isOpen ? <div>Print Modal Mock</div> : null),
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
  },
}));

const sampleWaitingItem = {
  id: 'req-1',
  protocolNumber: 'REG-2026-0100',
  priority: 'URGENCIA',
  waitingDays: 65,
  queuePosition: 1,
  score: 865,
  scoreBreakdown: { waitingDays: 65, waitingPoints: 65, priorityPoints: 500, elderlyPoints: 300, age: 82 },
  createdAt: '2026-04-01T10:00:00.000Z',
  patient: { id: 'p-1', name: 'JOSÉ PEREIRA', cpf: '12345678901', cns: '700000000000001', birthDate: '1944-05-10', gender: 'M' },
  procedure: { id: 'proc-1', code: '0301010072', name: 'Consulta Cardiologia', requiresRegulation: true },
  requestingHealthCenter: { id: 'hc-1', name: 'UBS Central' },
};

describe('WaitingListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access', 'regulation-operator:read'] });
    mockUseWaitingList.mockReturnValue({
      isLoading: false,
      refetch: vi.fn(),
      data: {
        total: 2,
        kpis: { totalWaiting: 2, averageWaitingDays: 45, urgencyCount: 1, priorityCount: 1, availableSlotsCount: 8 },
        items: [
          sampleWaitingItem,
          {
            ...sampleWaitingItem,
            id: 'req-2',
            protocolNumber: 'REG-2026-0101',
            priority: 'PRIORITARIO',
            waitingDays: 35,
            queuePosition: 2,
            score: 235,
            scoreBreakdown: { waitingDays: 35, waitingPoints: 35, priorityPoints: 200, elderlyPoints: 0, age: 40 },
            patient: { id: 'p-2', name: 'ANA COSTA', cpf: '98765432100' },
          },
          {
            ...sampleWaitingItem,
            id: 'req-3',
            protocolNumber: 'REG-2026-0102',
            priority: 'ELETIVO',
            waitingDays: 10,
            queuePosition: 3,
            score: 10,
            scoreBreakdown: { waitingDays: 10, waitingPoints: 10, priorityPoints: 0, elderlyPoints: 0, age: 30 },
            patient: { id: 'p-3', name: 'CARLOS LIMA', cpf: '11122233344' },
          },
        ],
      },
    });
    mockUseAvailableSlots.mockReturnValue({ data: [], isLoading: false });
    mockSimulate.mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
      isError: false,
      data: {
        summary: { totalRequestsEvaluated: 0, totalSlotsAvailable: 0, totalMatchesProposed: 0, totalUnmatched: 0 },
        matches: [],
        unmatched: [],
      },
    });
  });

  it('renders KPIs, ranked waiting list, filters, and opens simulation modal', () => {
    renderWithProviders(<WaitingListPage />);

    expect(screen.getByText('Fila de Espera da Regulação')).toBeInTheDocument();
    expect(screen.getByText('JOSÉ PEREIRA')).toBeInTheDocument();
    expect(screen.getByText('ANA COSTA')).toBeInTheDocument();
    expect(screen.getByText('CARLOS LIMA')).toBeInTheDocument();
    expect(screen.getByText('865 pts')).toBeInTheDocument();

    // Change filters
    fireEvent.change(screen.getByPlaceholderText(/Buscar paciente/i), { target: { value: 'JOSÉ' } });
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'grp-1' } });
    fireEvent.change(selects[1], { target: { value: 'proc-1' } });
    fireEvent.change(selects[2], { target: { value: 'URGENCIA' } });
    fireEvent.change(selects[3], { target: { value: 'hc-1' } });
    fireEvent.change(selects[4], { target: { value: 'ABOVE_60' } });

    // Open simulation modal
    fireEvent.click(screen.getByRole('button', { name: /Simular Agendamento Automático/i }));
    expect(screen.getByText(/Simulação de Agendamento Automático/i)).toBeInTheDocument();
  });

  it('renders loading and empty states', () => {
    mockUseWaitingList.mockReturnValueOnce({ isLoading: true, refetch: vi.fn(), data: undefined });
    const { rerender } = renderWithProviders(<WaitingListPage />);
    expect(screen.getByText(/Carregando e calculando ordenação/i)).toBeInTheDocument();

    mockUseWaitingList.mockReturnValueOnce({
      isLoading: false,
      refetch: vi.fn(),
      data: { total: 0, items: [], kpis: { totalWaiting: 0, averageWaitingDays: 0, urgencyCount: 0, priorityCount: 0, availableSlotsCount: 0 } },
    });
    rerender(<WaitingListPage />);
    expect(screen.getByText(/Nenhum paciente aguardando agendamento/i)).toBeInTheDocument();
  });
});

describe('AutoSchedulingRulesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.confirm = vi.fn().mockReturnValue(true);
    mockCreateRule.mockResolvedValue({});
    mockUpdateRule.mockResolvedValue({});
    mockDeleteRule.mockResolvedValue({});
    mockUseAutoSchedulingRules.mockReturnValue({
      isLoading: false,
      refetch: vi.fn(),
      data: [
        {
          id: 'rule-global',
          ruleName: 'Regra Padrão Municipal',
          isActive: true,
          weightWaitingDays: 1,
          weightPriorityUrgency: 500,
          weightPriorityPriority: 200,
          weightElderly80Plus: 300,
          weightElderly60Plus: 100,
          minLeadTimeDays: 3,
          maxScheduleHorizonDays: 60,
          respectHealthCenterQuotas: true,
          allowAutoExecution: true,
        },
        {
          id: 'rule-proc',
          ruleName: 'Regra Cardiologia',
          procedureId: 'proc-1',
          procedure: { id: 'proc-1', code: '0301010072', name: 'Consulta Cardiologia' },
          isActive: false,
          weightWaitingDays: 2,
          weightPriorityUrgency: 600,
          weightPriorityPriority: 250,
          weightElderly80Plus: 300,
          weightElderly60Plus: 100,
          minLeadTimeDays: 2,
          maxScheduleHorizonDays: 45,
          respectHealthCenterQuotas: false,
          allowAutoExecution: false,
        },
      ],
    });
  });

  it('lists rules, creates a new rule, edits an existing rule, and deletes a non-global rule', async () => {
    renderWithProviders(<AutoSchedulingRulesPage />);

    expect(screen.getByText('Regra Padrão Municipal')).toBeInTheDocument();
    expect(screen.getByText('Regra Cardiologia')).toBeInTheDocument();

    // Open create modal and submit
    fireEvent.click(screen.getByRole('button', { name: /Nova Regra de Agendamento/i }));
    fireEvent.change(screen.getByPlaceholderText(/Regra Padrão de Consultas/i), {
      target: { value: 'Regra Grupo Tomo' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Grupo de Procedimentos/i }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'grp-1' } });
    fireEvent.click(screen.getByRole('button', { name: /Criar Regra|Salvar/i }));

    await waitFor(() => {
      expect(mockCreateRule).toHaveBeenCalledWith(
        expect.objectContaining({ ruleName: 'Regra Grupo Tomo', procedureGroupId: 'grp-1' }),
      );
    });

    // Edit rule
    fireEvent.click(screen.getAllByTitle('Editar Regra')[1]);
    expect(screen.getByText('Editar Regra de Agendamento')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Salvar/i }));
    await waitFor(() => expect(mockUpdateRule).toHaveBeenCalled());

    // Delete non-global rule
    fireEvent.click(screen.getByTitle('Excluir Regra'));
    await waitFor(() => expect(mockDeleteRule).toHaveBeenCalledWith('rule-proc'));
  });
});

describe('AutoSchedulingSimulationModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExecute.mockResolvedValue({});
  });

  it('displays proposed matches, toggles selection, switches to unmatched tab, and confirms batch', async () => {
    const onClose = vi.fn();
    const onSuccess = vi.fn();
    const simResponse = {
      summary: {
        totalRequestsEvaluated: 2,
        totalSlotsAvailable: 1,
        totalMatchesProposed: 1,
        totalUnmatched: 1,
        minDateConsidered: '2026-07-01',
        maxDateConsidered: '2026-08-30',
      },
      matches: [
        {
          matchId: 'm-1',
          regulationRequestId: 'req-1',
          scheduleSlotId: 'slot-1',
          score: 865,
          scoreBreakdown: { waitingDays: 65, waitingPoints: 65, priorityPoints: 500, elderlyPoints: 300, age: 82 },
          request: {
            protocolNumber: 'REG-2026-0100',
            priority: 'URGENCIA',
            patient: { name: 'JOSÉ PEREIRA', cpf: '12345678901' },
            procedure: { name: 'Consulta Cardiologia' },
            requestingHealthCenter: { name: 'UBS Central' },
          },
          slot: {
            date: '2026-07-10',
            time: '09:00',
            schedule: {
              executingHealthCenter: { name: 'Policlínica Municipal' },
              doctor: { user: { name: 'Dr. Marcos' } },
            },
          },
        },
      ],
      unmatched: [
        {
          patientName: 'MARIA SEM VAGA',
          protocolNumber: 'REG-2026-0200',
          procedureName: 'Tomografia',
          reason: 'Sem vaga disponível na janela',
        },
      ],
    };

    mockSimulate.mockReturnValue({
      mutate: (_payload: any, opts?: any) => opts?.onSuccess?.(simResponse),
      isPending: false,
      isError: false,
      data: simResponse,
    });

    renderWithProviders(
      <AutoSchedulingSimulationModal isOpen={true} onClose={onClose} onSuccess={onSuccess} />,
    );

    expect(screen.getByText('JOSÉ PEREIRA')).toBeInTheDocument();
    expect(screen.getByText(/Superprioridade 80\+/i)).toBeInTheDocument();

    // Switch to UNMATCHED tab
    fireEvent.click(screen.getByRole('button', { name: /Pacientes Sem Vaga/i }));
    expect(screen.getByText('MARIA SEM VAGA')).toBeInTheDocument();
    expect(screen.getByText('Sem vaga disponível na janela')).toBeInTheDocument();

    // Switch back to MATCHES and confirm batch
    fireEvent.click(screen.getByRole('button', { name: /Casamentos Sugeridos/i }));
    fireEvent.click(screen.getByRole('button', { name: /Efetivar|Confirmar/i }));

    await waitFor(() => {
      expect(mockExecute).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'EFETIVO_MANUAL',
          matches: [expect.objectContaining({ regulationRequestId: 'req-1', scheduleSlotId: 'slot-1' })],
        }),
      );
      expect(onSuccess).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('renders loading and error states in simulation modal', () => {
    mockSimulate.mockReturnValueOnce({ mutate: vi.fn(), isPending: true, isError: false, data: undefined });
    const { rerender } = renderWithProviders(
      <AutoSchedulingSimulationModal isOpen={true} onClose={vi.fn()} />,
    );
    expect(screen.getByText(/Executando simulação de agendamento/i)).toBeInTheDocument();

    mockSimulate.mockReturnValueOnce({
      mutate: vi.fn(),
      isPending: false,
      isError: true,
      error: { response: { data: { message: 'Erro no motor' } } },
    });
    rerender(<AutoSchedulingSimulationModal isOpen={true} onClose={vi.fn()} />);
    expect(screen.getByText('Erro no motor')).toBeInTheDocument();
  });
});

describe('BookSlotModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockBookSlot.mockResolvedValue({});
  });

  it('renders available and disabled slots, filters, selects, and books a slot', async () => {
    const onClose = vi.fn();
    const onSuccess = vi.fn();
    mockUseAvailableSlots.mockReturnValue({
      isLoading: false,
      data: [
        {
          id: 'slot-1',
          date: '2026-07-15',
          time: '08:00',
          slotType: 'PRIMEIRA_VEZ',
          isProcedureDisabled: false,
          schedule: {
            executingHealthCenter: { id: 'hc-2', name: 'Policlínica Municipal' },
            doctor: { user: { name: 'Dr. Marcos' } },
          },
        },
        {
          id: 'slot-2',
          date: '2026-07-15',
          time: '09:00',
          slotType: 'RETORNO',
          isProcedureDisabled: true,
          disabledReason: 'Procedimento bloqueado na escala',
          schedule: {
            executingHealthCenter: { id: 'hc-2', name: 'Policlínica Municipal' },
            doctor: { user: { name: 'Dr. Marcos' } },
          },
        },
      ],
    });

    renderWithProviders(
      <BookSlotModal isOpen={true} onClose={onClose} request={sampleWaitingItem as any} onSuccess={onSuccess} />,
    );

    expect(screen.getByText('Agendar Paciente na Escala')).toBeInTheDocument();
    expect(screen.getByText('Bloqueado')).toBeInTheDocument();

    // Click disabled slot -> shows warning
    fireEvent.click(screen.getByText('09:00'));
    // Select valid slot
    fireEvent.click(screen.getByText('08:00'));
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Agendamento/i }));

    await waitFor(() => {
      expect(mockBookSlot).toHaveBeenCalledWith({ slotId: 'slot-1', regulationRequestId: 'req-1' });
      expect(onSuccess).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('shows empty slots state and opens print modal', () => {
    mockUseAvailableSlots.mockReturnValue({ isLoading: false, data: [] });
    renderWithProviders(
      <BookSlotModal isOpen={true} onClose={vi.fn()} request={sampleWaitingItem as any} />,
    );
    expect(screen.getByText(/Nenhuma vaga aberta disponível/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Imprimir Ficha de Solicitação/i }));
    expect(screen.getByText('Print Modal Mock')).toBeInTheDocument();
  });
});

describe('ScheduleRegulationModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockScheduleRequest.mockResolvedValue({});
    mockUseRegulationQuotas.mockReturnValue({
      data: [{ id: 'q-1', startTime: '08:00', procedure: { name: 'Cardiologia' }, reservedSlots: 1, totalSlots: 10 }],
    });
  });

  it('validates required fields and submits scheduling payload', async () => {
    const onClose = vi.fn();
    renderWithProviders(
      <ScheduleRegulationModal isOpen={true} onClose={onClose} request={sampleWaitingItem as any} />,
    );

    // Submit empty -> validation error
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Agendamento/i }));
    expect(mockScheduleRequest).not.toHaveBeenCalled();

    // Fill executing health center, date, quota
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'hc-2' } });
    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: '2026-07-20' } });
    fireEvent.change(selects[1], { target: { value: 'q-1' } });

    fireEvent.click(screen.getByRole('button', { name: /Confirmar Agendamento/i }));
    await waitFor(() => {
      expect(mockScheduleRequest).toHaveBeenCalledWith({
        id: 'req-1',
        payload: expect.objectContaining({
          executingHealthCenterId: 'hc-2',
          targetDate: '2026-07-20',
          quotaId: 'q-1',
        }),
      });
      expect(onClose).toHaveBeenCalled();
    });
  });
});
