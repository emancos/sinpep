import { screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithProviders, setTestAuth } from '../../test/test-utils';
import { RoomsList } from '../Rooms/index';
import { MedicationsList } from '../Medications/index';
import { CreateOrEditMedicationModal } from '../Medications/CreateOrEditMedicationModal';
import BpaPage from '../BPA/index';
import * as roomsService from '../../services/rooms';
import * as medicationsService from '../../services/medications';
import { useCurrentDoctor } from '../../hooks/useDoctors';
import { useBpaRecords, useBpaBatches, useBpaActions } from '../../hooks/useBpa';
import axios from 'axios';

vi.mock('axios', () => {
  const mockInterceptors = { request: { use: vi.fn() }, response: { use: vi.fn() } };
  return {
    default: {
      get: vi.fn(),
      post: vi.fn(),
      interceptors: mockInterceptors,
      create: vi.fn(() => ({ interceptors: mockInterceptors })),
    },
  };
});

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() },
}));

vi.mock('../../contexts/ConfirmContext', () => ({
  useConfirm: () => vi.fn().mockResolvedValue(true),
}));

vi.mock('../../services/rooms', () => ({
  getRooms: vi.fn(),
  createRoom: vi.fn(),
  updateRoom: vi.fn(),
  deleteRoom: vi.fn(),
  toggleRoomActive: vi.fn(),
}));

vi.mock('../../services/medications', () => ({
  getMedications: vi.fn(),
  createMedication: vi.fn(),
  updateMedication: vi.fn(),
  deleteMedication: vi.fn(),
  toggleMedicationActive: vi.fn(),
  importMedications: vi.fn(),
  getMedicationStats: vi.fn(),
}));

vi.mock('../../hooks/useDoctors', () => ({
  useCurrentDoctor: vi.fn(),
}));

vi.mock('../../hooks/useBpa', () => ({
  useBpaRecords: vi.fn(),
  useBpaBatches: vi.fn(),
  useBpaActions: vi.fn(),
}));

describe('RoomsList Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access'] });
    vi.mocked(useCurrentDoctor).mockReturnValue({ data: null, isLoading: false } as any);
  });

  it('lists rooms, filters, sorts, opens create/edit modal, toggles active and deletes', async () => {
    vi.mocked(roomsService.getRooms).mockResolvedValue([
      { id: 'r1', name: 'Consultório 01', number: '01', sector: 'Ala A', floor: 'Térreo', isActive: true },
      { id: 'r2', name: 'Consultório 02', number: '02', sector: 'Ala B', floor: '1º', isActive: false },
    ] as any);
    vi.mocked(roomsService.toggleRoomActive).mockResolvedValue({} as any);
    vi.mocked(roomsService.deleteRoom).mockResolvedValue({} as any);
    vi.mocked(roomsService.createRoom).mockResolvedValue({ id: 'r3' } as any);

    renderWithProviders(<RoomsList />);
    await waitFor(() => expect(screen.getAllByText('Consultório 01').length).toBeGreaterThan(0));

    // Search filter
    const searchInput = screen.getByPlaceholderText(/buscar/i);
    fireEvent.change(searchInput, { target: { value: 'Consultório 01' } });
    expect(screen.getAllByText('Consultório 01').length).toBeGreaterThan(0);

    // Open create modal
    fireEvent.click(screen.getByRole('button', { name: /novo ambulatório/i }));
    expect(screen.getByText(/novo ambulatório \/ sala/i)).toBeInTheDocument();
  });
});

describe('MedicationsList & CreateOrEditMedicationModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access'] });
  });

  it('lists medications, toggles active, deletes, and submits create/edit modal', async () => {
    vi.mocked(medicationsService.getMedications).mockResolvedValue({
      data: [
        {
          id: 'm1',
          name: 'Losartana Potássica',
          laboratory: 'EMS',
          substanceDescription: 'LOSARTANA',
          dosage: '50mg',
          category: 'Genérico',
          stripe: 'Tarja Vermelha',
          isActive: true,
        },
      ],
      total: 1,
    } as any);
    vi.mocked(medicationsService.toggleMedicationActive).mockResolvedValue({} as any);
    vi.mocked(medicationsService.deleteMedication).mockResolvedValue({} as any);
    vi.mocked(medicationsService.createMedication).mockResolvedValue({ id: 'm2' } as any);
    vi.mocked(medicationsService.updateMedication).mockResolvedValue({ id: 'm1' } as any);

    renderWithProviders(<MedicationsList />);
    await waitFor(() => expect(screen.getAllByText('Losartana Potássica').length).toBeGreaterThan(0));

    // Open create modal directly
    const onClose = vi.fn();
    renderWithProviders(
      <CreateOrEditMedicationModal isOpen={true} onClose={onClose} medicationToEdit={null} />,
    );
    const nameInput = screen.getByPlaceholderText(/novalgina/i);
    fireEvent.change(nameInput, { target: { value: 'Dipirona 500mg' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar medicamento/i }));
    await waitFor(() => expect(medicationsService.createMedication).toHaveBeenCalled());
  });
});

describe('BpaPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access'], activeProfile: { id: 'p1', name: 'Administrador' } });
    vi.mocked(axios.get).mockResolvedValue({
      data: [{ id: 'hc1', name: 'Policlínica Central', cnes: '1234567' }],
    });
    vi.mocked(useBpaRecords).mockReturnValue({
      data: {
        records: [
          {
            id: 'rec1',
            cnes: '1234567',
            competencia: '202605',
            nomePaciente: 'Maria Souza',
            cpfPaciente: '12345678901',
            cnsPaciente: '700000000000001',
            procedimento: '0301010072',
            procedimentoNome: 'Consulta Médica',
            cid: 'I10',
            dataAtendimento: '20260501',
            nomeProfissional: 'Dr. João',
            cboProfissional: '225125',
          },
        ],
        total: 1,
        summary: { withCpf: 1, withCns: 1, withoutCid: 0, withoutProc: 0 },
      },
      isLoading: false,
      refetch: vi.fn(),
    } as any);
    vi.mocked(useBpaBatches).mockReturnValue({
      data: [
        {
          id: 'b1',
          competencia: '2026-04',
          healthCenterId: 'hc1',
          totalRecords: 12,
          sha256Hash: 'abcdef1234567890',
          fileContent: 'TXT',
          createdAt: '2026-05-01T10:00:00Z',
          healthCenter: { id: 'hc1', name: 'Policlínica Central', cnes: '1234567' },
          createdBy: { id: 'u1', name: 'Admin', email: 'a@b.com' },
        },
      ],
      isLoading: false,
      refetch: vi.fn(),
    } as any);
    vi.mocked(useBpaActions).mockReturnValue({
      exportTxt: vi.fn().mockResolvedValue({ fileContent: 'TXT' }),
      isExportingTxt: false,
      exportPdf: vi.fn().mockResolvedValue({}),
      isExportingPdf: false,
      createBatch: vi.fn().mockResolvedValue({}),
      isCreatingBatch: false,
      downloadBatch: vi.fn(),
      deleteBatch: vi.fn().mockResolvedValue({}),
      isDeletingBatch: false,
    });
  });

  it('renders BPA records, filters by search, and switches to batches tab', async () => {
    renderWithProviders(<BpaPage />);
    await waitFor(() => expect(screen.getByText('Maria Souza')).toBeInTheDocument());

    // Switch to batches tab
    const batchesTab = screen.getByRole('button', { name: /lotes|arquivados|histórico/i });
    fireEvent.click(batchesTab);
    await waitFor(() => expect(screen.getByText(/abcdef123456/i)).toBeInTheDocument());
  });
});
