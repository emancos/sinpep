import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { HealthCenterDetails } from '../Details';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';

const mockNavigate = vi.fn();
const mockConfirm = vi.fn();
const mockUseHealthCenter = vi.fn();
const mockUseHealthCenters = vi.fn();
const mockCreateAcs = vi.fn();
const mockUpdateAcs = vi.fn();
const mockDeleteAcs = vi.fn();
const mockToggleAcs = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../../contexts/ConfirmContext', () => ({
  useConfirm: () => mockConfirm,
}));

vi.mock('../../../hooks/useHealthCenters', () => ({
  useHealthCenter: (...args: any[]) => mockUseHealthCenter(...args),
  useHealthCenters: (...args: any[]) => mockUseHealthCenters(...args),
}));

vi.mock('../../../hooks/useHealthAgents', () => ({
  useCreateHealthAgent: () => ({ mutate: mockCreateAcs, isPending: false }),
  useUpdateHealthAgent: () => ({ mutate: mockUpdateAcs, isPending: false }),
  useDeleteHealthAgent: () => ({ mutate: mockDeleteAcs, isPending: false }),
  useToggleHealthAgentActive: () => ({ mutate: mockToggleAcs, isPending: false }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

const sampleHealthCenter = {
  id: 'hc-1',
  name: 'UBS Central',
  cnes: '1234567',
  nurseName: 'Enf. Joana',
  stSolicitante: true,
  stExecutante: true,
  address: 'Rua Central, 100 - Centro - São Bento/PB',
  healthAgents: [
    { id: 'ag-1', name: 'Carlos Agente', phone: '83999998888', microArea: '01', isActive: true },
    { id: 'ag-2', name: 'Inativo Agente', phone: '', microArea: '', isActive: false },
  ],
  patients: [
    { id: 'pat-1', name: 'José Paciente', cpf: '11122233344', cns: '700000000000001', gender: 'M' },
    { id: 'pat-2', name: 'Ana Paciente', cpf: '55566677788', cns: '700000000000002', gender: 'F' },
  ],
};

describe('HealthCenterDetails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access', 'health-agents:write'] });
    mockUseHealthCenter.mockReturnValue({
      data: sampleHealthCenter,
      isLoading: false,
      isError: false,
      error: null,
    });
    mockUseHealthCenters.mockReturnValue({
      data: {
        data: [
          { id: 'hc-1', name: 'UBS Central', cnes: '1234567' },
          { id: 'hc-2', name: 'UBS Destino', cnes: '7654321' },
        ],
      },
      isLoading: false,
    });
  });

  const renderDetails = (url = '/health-centers/hc-1') =>
    renderWithProviders(
      <Routes>
        <Route path="/health-centers/:id" element={<HealthCenterDetails />} />
      </Routes>,
      { routerProps: { initialEntries: [url] } },
    );

  it('renders loading and error states', () => {
    mockUseHealthCenter.mockReturnValue({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });
    const { unmount } = renderDetails();
    expect(screen.getByText('Carregando detalhes da UBS...')).toBeInTheDocument();
    unmount();

    mockUseHealthCenter.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('UBS inexistente'),
    });
    renderDetails();
    expect(screen.getByText('UBS inexistente')).toBeInTheDocument();
  });

  it('displays general info and switches to patients tab with search filtering', async () => {
    const user = userEvent.setup();
    renderDetails();

    expect(screen.getAllByText('UBS Central').length).toBeGreaterThan(0);
    expect(screen.getByText('Unidade Solicitante')).toBeInTheDocument();
    expect(screen.getByText('Unidade Executante')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Pacientes/i }));
    expect(screen.getByText('José Paciente')).toBeInTheDocument();
    expect(screen.getByText('Ana Paciente')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText(/Buscar por nome, CPF ou CNS/i);
    await user.type(searchInput, 'Ana');
    expect(screen.getByText('Ana Paciente')).toBeInTheDocument();
    expect(screen.queryByText('José Paciente')).not.toBeInTheDocument();
  });

  it('auto-selects agents tab on search match and supports ACS CRUD, toggle, delete and transfer', async () => {
    const user = userEvent.setup();
    mockConfirm.mockResolvedValue(true);
    mockCreateAcs.mockImplementation((_p, opts) => opts.onSuccess());
    mockUpdateAcs.mockImplementation((_p, opts) => opts.onSuccess());
    mockDeleteAcs.mockImplementation((_p, opts) => opts.onSuccess());
    mockToggleAcs.mockImplementation((_p, opts) => opts.onSuccess());

    renderDetails('/health-centers/hc-1?search=Carlos');

    await waitFor(() => {
      expect(screen.getByText('Correspondência')).toBeInTheDocument();
    });

    // Show inactive agents
    await user.click(screen.getByRole('checkbox'));
    expect(screen.getByText('Inativo Agente')).toBeInTheDocument();

    // Create ACS
    await user.click(screen.getByRole('button', { name: /Adicionar ACS/i }));
    expect(screen.getByText('Novo Agente de Saúde')).toBeInTheDocument();
    const inputs = screen.getAllByRole('textbox');
    await user.type(inputs[0], 'Novo Agente');
    await user.type(inputs[1], '83988887777');
    await user.type(inputs[2], '05');
    await user.click(screen.getByRole('button', { name: /Cadastrar Agente/i }));
    await waitFor(() => expect(mockCreateAcs).toHaveBeenCalled());

    // Edit ACS
    await user.click(screen.getAllByRole('button', { name: 'Editar' })[0]);
    expect(screen.getByText('Editar Agente de Saúde')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Salvar Alterações/i }));
    await waitFor(() => expect(mockUpdateAcs).toHaveBeenCalled());

    // Transfer ACS
    await user.click(screen.getAllByRole('button', { name: /Transferir/i })[0]);
    expect(screen.getByText('Transferir Agente de Saúde')).toBeInTheDocument();
    await user.selectOptions(screen.getByRole('combobox'), 'hc-2');
    await user.click(screen.getByRole('button', { name: /Confirmar Transferência/i }));
    await waitFor(() =>
      expect(mockUpdateAcs).toHaveBeenCalledWith(
        { id: 'ag-1', data: { healthCenterId: 'hc-2' } },
        expect.any(Object),
      ),
    );

    // Toggle active and delete
    await user.click(screen.getAllByTitle('Desabilitar')[0]);
    expect(mockToggleAcs).toHaveBeenCalledWith('ag-1', expect.any(Object));

    await user.click(screen.getAllByTitle('Excluir Definitivamente')[0]);
    expect(mockDeleteAcs).toHaveBeenCalledWith('ag-1', expect.any(Object));
  });
});
