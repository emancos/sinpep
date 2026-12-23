import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../../../services/api';
import { CreatePatientModal } from '../CreatePatientModal';
import { EnqueuePriorityModal } from '../EnqueuePriorityModal';
import { SelectRoomModal } from '../SelectRoomModal';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';

const mockCreatePatientFromEsus = vi.fn();
const mockGetRooms = vi.fn();
const mockAllocateRoom = vi.fn();
const mockDeallocateRoom = vi.fn();

vi.mock('../../../services/api', () => ({
  default: {
    get: vi.fn(),
  },
}));

vi.mock('../../../services/reception', () => ({
  createPatientFromEsus: (...args: any[]) => mockCreatePatientFromEsus(...args),
}));

vi.mock('../../../services/rooms', () => ({
  getRooms: (...args: any[]) => mockGetRooms(...args),
  allocateRoom: (...args: any[]) => mockAllocateRoom(...args),
  deallocateRoom: (...args: any[]) => mockDeallocateRoom(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

describe('CreatePatientModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
    (api.get as any).mockImplementation((url: string) => {
      if (url.includes('/health-centers')) {
        return Promise.resolve({
          data: { data: [{ id: 'hc-1', name: 'UBS Central' }] },
        });
      }
      if (url.includes('/health-agents')) {
        return Promise.resolve({
          data: { data: [{ id: 'ag-1', name: 'Maria ACS', microArea: '01' }] },
        });
      }
      return Promise.resolve({ data: { data: [] } });
    });
  });

  it('loads health centers & agents, selects priority, adds phone, and submits', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSuccess = vi.fn();
    mockCreatePatientFromEsus.mockResolvedValue({});

    renderWithProviders(
      <CreatePatientModal
        data={{
          specialty: 'CARDIOLOGIA',
          patient: {
            pacienteNome: 'JOÃO DA SILVA',
            pacienteNuCpf: '11122233344',
            pacienteDtNascimento: '1980-05-15',
            pacienteNoMae: 'MARIA DA SILVA',
            noEstabelecimentoExecutante: 'Policlínica',
            coCnesEstabelecimentoExecutante: '2606712',
            pacienteTelefones: [{ nuTelefone: '83999990000' }],
          },
        }}
        onClose={onClose}
        onSuccess={onSuccess}
      />,
    );

    expect(screen.getByText('JOÃO DA SILVA')).toBeInTheDocument();
    expect(screen.getByText('15/05/1980')).toBeInTheDocument();

    // Select health center
    await waitFor(() => expect(screen.getByText('UBS Central')).toBeInTheDocument());
    await user.selectOptions(screen.getAllByRole('combobox')[0], 'hc-1');

    // Select health agent
    await waitFor(() => expect(screen.getByText(/Maria ACS/i)).toBeInTheDocument());
    await user.selectOptions(screen.getAllByRole('combobox')[1], 'ag-1');

    // Select priority
    await user.click(screen.getByRole('button', { name: /Paciente Prioritário/i }));

    // Add another phone
    await user.click(screen.getByRole('button', { name: /\+ Adicionar outro telefone/i }));
    const phoneInputs = screen.getAllByPlaceholderText('(99) 99999-9999');
    await user.type(phoneInputs[1], '83988887777');

    // Submit
    await user.click(screen.getByRole('button', { name: /Salvar e Colocar na Fila/i }));
    await waitFor(() => expect(mockCreatePatientFromEsus).toHaveBeenCalled());
    expect(onSuccess).toHaveBeenCalled();

    // Cancel button
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('EnqueuePriorityModal', () => {
  it('requires priority selection and calls onConfirm with selected priority', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onConfirm = vi.fn();

    renderWithProviders(
      <EnqueuePriorityModal
        patient={{
          pacienteNome: 'MARIA SOUZA',
          pacienteNuCpf: '22233344455',
          hrMarcacao: '08:30',
        }}
        specialty="DERMATOLOGIA"
        onClose={onClose}
        onConfirm={onConfirm}
        isPending={false}
      />,
    );

    expect(screen.getByText('MARIA SOUZA')).toBeInTheDocument();
    const submitBtn = screen.getByRole('button', { name: /Confirmar e Adicionar à Fila/i });
    expect(submitBtn).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /Paciente Convencional/i }));
    expect(submitBtn).toBeDisabled();

    const keyInput = screen.getByLabelText(/Chave de Autorização \(e-SUS Regulação\)/i);
    await user.type(keyInput, 'jkkkpn');
    expect(keyInput).toHaveValue('JKKKPN');
    expect(submitBtn).toBeEnabled();

    await user.click(screen.getByRole('button', { name: /Paciente Prioritário/i }));
    await user.click(submitBtn);
    expect(onConfirm).toHaveBeenCalledWith('PRIORITARIO', 'JKKKPN');

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('SelectRoomModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
    mockGetRooms.mockResolvedValue([
      {
        id: 'room-1',
        number: '01',
        name: 'Consultório A',
        sector: 'Ala Norte',
        floor: '1º Andar',
        isOccupied: false,
      },
      {
        id: 'room-2',
        number: '02',
        name: 'Consultório B',
        sector: 'Ala Sul',
        floor: 'Térreo',
        isOccupied: true,
        currentAllocation: { specialtyName: 'ORTOPEDIA' },
      },
      {
        id: 'room-3',
        number: '03',
        name: 'Consultório C',
        isOccupied: true,
        currentAllocation: { specialtyName: 'CARDIOLOGIA' },
      },
    ]);
  });

  it('returns null when closed', () => {
    const { container } = renderWithProviders(
      <SelectRoomModal
        isOpen={false}
        onClose={vi.fn()}
        specialtyName="CARDIOLOGIA"
        date="2026-11-24"
        currentAllocation={null}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('filters rooms, allocates an available room, and deallocates current room', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSuccess = vi.fn();
    mockAllocateRoom.mockResolvedValue({ room: { name: 'Consultório A', number: '01' } });
    mockDeallocateRoom.mockResolvedValue({ message: 'Desocupado!' });

    const { unmount } = renderWithProviders(
      <SelectRoomModal
        isOpen={true}
        onClose={onClose}
        specialtyName="CARDIOLOGIA"
        date="2026-11-24"
        currentAllocation={null}
        onSuccess={onSuccess}
        isMandatory={true}
      />,
    );

    await waitFor(() => expect(screen.getByText('Consultório A')).toBeInTheDocument());
    expect(screen.getByText(/Ocupado: ORTOPEDIA/i)).toBeInTheDocument();

    // Search filter
    await user.type(screen.getByPlaceholderText(/Pesquisar ambulatório/i), 'Ala Norte');
    expect(screen.getByText('Consultório A')).toBeInTheDocument();
    expect(screen.queryByText('Consultório B')).not.toBeInTheDocument();

    // Select and allocate
    await user.click(screen.getByText('Consultório A'));
    await user.click(screen.getByRole('button', { name: /Vincular Sala/i }));
    await waitFor(() =>
      expect(mockAllocateRoom).toHaveBeenCalledWith(
        { roomId: 'room-1', specialtyName: 'CARDIOLOGIA', date: '2026-11-24' },
        'test-jwt-token',
      ),
    );
    expect(onSuccess).toHaveBeenCalled();
    unmount();

    // With currentAllocation -> deallocate
    renderWithProviders(
      <SelectRoomModal
        isOpen={true}
        onClose={onClose}
        specialtyName="CARDIOLOGIA"
        date="2026-11-24"
        currentAllocation={{ id: 'alloc-1', roomId: 'room-3', specialtyName: 'CARDIOLOGIA', date: '2026-11-24' } as any}
        onSuccess={onSuccess}
      />,
    );

    await waitFor(() => expect(screen.getByText('Ambulatório Atual')).toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: /Desocupar Ambulatório/i }));
    await waitFor(() =>
      expect(mockDeallocateRoom).toHaveBeenCalledWith(
        { specialtyName: 'CARDIOLOGIA', date: '2026-11-24' },
        'test-jwt-token',
      ),
    );
  });
});
