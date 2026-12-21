import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TvPanel } from '../TvPanel';
import { PriorityRuleSelector } from '../PriorityRuleSelector';
import { SpecialtyCardsGrid } from '../components/SpecialtyCardsGrid';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';

const mockGetReceptionSchedule = vi.fn();
const mockGetRoomAllocations = vi.fn();
const mockGetQueueSettings = vi.fn();
const mockUpdateQueueSettings = vi.fn();
const mockSocketOn = vi.fn();
const mockSocketOff = vi.fn();

vi.mock('../../../services/reception', () => ({
  getReceptionSchedule: (...args: any[]) => mockGetReceptionSchedule(...args),
  getQueueSettings: (...args: any[]) => mockGetQueueSettings(...args),
  updateQueueSettings: (...args: any[]) => mockUpdateQueueSettings(...args),
}));

vi.mock('../../../services/rooms', () => ({
  getRoomAllocations: (...args: any[]) => mockGetRoomAllocations(...args),
}));

vi.mock('../../../contexts/SocketContext', () => ({
  useSocket: () => ({
    socket: {
      on: mockSocketOn,
      off: mockSocketOff,
    },
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

describe('TvPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
    mockGetRoomAllocations.mockResolvedValue([
      {
        specialtyName: 'CARDIOLOGIA',
        room: { id: 'r-1', number: '04', name: 'Consultório Cardio' },
      },
    ]);
  });

  it('renders empty waiting state when no patients are queued', async () => {
    mockGetReceptionSchedule.mockResolvedValue({});
    renderWithProviders(<TvPanel />);

    expect(await screen.findByText('Aguardando próxima chamada')).toBeInTheDocument();
    expect(screen.getByText('UBS Central')).toBeInTheDocument();
    expect(mockSocketOn).toHaveBeenCalledWith('queue_updated', expect.any(Function));
  });

  it('renders current called patient, upcoming queue, and sound toggle', async () => {
    const user = userEvent.setup();
    mockGetReceptionSchedule.mockResolvedValue({
      CARDIOLOGIA: [
        {
          queueId: 'q-1',
          pacienteNome: 'CARLOS PRIORITARIO',
          isQueued: true,
          queueStatus: 'AGUARDANDO',
          priority: 'PRIORITARIO',
          source: 'SINPEP',
          hrMarcacao: '08:00',
          noProfissionalExecutante: 'DR. JOÃO',
        },
        {
          queueId: 'q-2',
          pacienteNome: 'MARIA PROXIMA',
          isQueued: true,
          queueStatus: 'AGUARDANDO',
          priority: 'CONVENCIONAL',
          source: 'ESUS',
          hrMarcacao: '08:30',
        },
      ],
    });

    renderWithProviders(<TvPanel />);

    expect(await screen.findByText('CARLOS PRIORITARIO')).toBeInTheDocument();
    expect(screen.getByText('Atendimento Prioritário')).toBeInTheDocument();
    expect(screen.getAllByText('Sala 04').length).toBeGreaterThan(0);
    expect(screen.getByText('MARIA PROXIMA')).toBeInTheDocument();
    expect(screen.getByText('2 na fila')).toBeInTheDocument();

    // Toggle sound button
    const muteBtn = screen.getByLabelText('Silenciar alerta sonoro');
    await user.click(muteBtn);
    expect(screen.getByLabelText('Ativar alerta sonoro')).toBeInTheDocument();
  });
});

describe('PriorityRuleSelector', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
    mockGetQueueSettings.mockResolvedValue({ rule: 'PRIORITY_FIRST' });
    mockUpdateQueueSettings.mockResolvedValue({ rule: 'INTERLEAVED' });
  });

  it('displays current rule and updates to INTERLEAVED and PRIORITY_FIRST', async () => {
    const user = userEvent.setup();
    renderWithProviders(<PriorityRuleSelector />);

    await waitFor(() => expect(mockGetQueueSettings).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: /Intercalar \(1x1\)/i }));
    await waitFor(() =>
      expect(mockUpdateQueueSettings).toHaveBeenCalledWith('INTERLEAVED', 'test-jwt-token'),
    );

    await user.click(screen.getByRole('button', { name: /Prioridades 1º/i }));
    await waitFor(() =>
      expect(mockUpdateQueueSettings).toHaveBeenCalledWith('PRIORITY_FIRST', 'test-jwt-token'),
    );
  });
});

describe('SpecialtyCardsGrid', () => {
  it('renders specialty cards for receptionist and doctor views and invokes onSelectSpecialty', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    const entries: Array<[string, any]> = [
      [
        'CARDIOLOGIA',
        [
          { isQueued: true, source: 'SINPEP' },
          { isQueued: false, source: 'ESUS' },
        ],
      ],
      ['ORTOPEDIA', [{ isQueued: false, source: 'ESUS' }]],
    ];

    const roomAllocationsMap = {
      CARDIOLOGIA: { room: { number: '02', name: 'Sala Cardio' } },
    };

    const specialtyMetaMap = {
      CARDIOLOGIA: {
        sources: ['ESUS', 'SINPEP'] as any,
        esusCount: 1,
        sinpepBookedCount: 1,
        sinpepAvailableSlots: 4,
        sinpepTotalSlots: 5,
        sinpepSchedules: [
          {
            scheduleId: 's-1',
            doctorName: 'DR. CARDIO',
            startTime: '08:00',
            endTime: '12:00',
            scheduleType: 'CONSULTA',
          },
        ],
      },
    };

    const { rerender } = renderWithProviders(
      <SpecialtyCardsGrid
        entries={entries}
        roomAllocationsMap={roomAllocationsMap}
        specialtyMetaMap={specialtyMetaMap}
        isDoctor={false}
        onSelectSpecialty={onSelect}
      />,
    );

    expect(screen.getByText('CARDIOLOGIA')).toBeInTheDocument();
    expect(screen.getByText('Sala 02 • Sala Cardio')).toBeInTheDocument();
    expect(screen.getByText('Ambulatório pendente')).toBeInTheDocument();
    expect(screen.getByText('2 pacientes')).toBeInTheDocument();
    expect(screen.getByText('1 paciente')).toBeInTheDocument();
    expect(screen.getByText('4 vagas livres')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /CARDIOLOGIA/i }));
    expect(onSelect).toHaveBeenCalledWith('CARDIOLOGIA');

    // Doctor view
    rerender(
      <SpecialtyCardsGrid
        entries={entries}
        roomAllocationsMap={roomAllocationsMap}
        specialtyMetaMap={specialtyMetaMap}
        isDoctor={true}
        onSelectSpecialty={onSelect}
      />,
    );
    expect(screen.getByText('1 na fila (2 agendados)')).toBeInTheDocument();
  });
});
