import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { DoctorsList } from '../index';
import { DoctorDetails } from '../Details';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';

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

const mockUseDoctors = vi.fn();
const mockUseDoctor = vi.fn();
const mockToggleDoctorActive = vi.fn();
const mockDeleteDoctor = vi.fn();

vi.mock('../../../hooks/useDoctors', () => ({
  useDoctors: (...args: any[]) => mockUseDoctors(...args),
  useDoctor: (...args: any[]) => mockUseDoctor(...args),
  useToggleDoctorActive: () => ({ mutate: mockToggleDoctorActive, isPending: false }),
  useDeleteDoctor: () => ({ mutate: mockDeleteDoctor, isPending: false }),
}));

const sampleDoctors = [
  {
    id: 'doc-1',
    name: 'Dr. Carlos Silva',
    cpf: '111.222.333-44',
    cns: '700000000000001',
    crm: '12345',
    crmState: 'PE',
    isActive: true,
    doctorSpecialties: [
      { specialtyId: 'sp-1', specialty: { id: 'sp-1', name: 'CARDIOLOGIA' } },
    ],
    user: {
      id: 'u-1',
      name: 'Dr. Carlos Silva',
      email: 'carlos@sinpep.local',
      healthCenter: {
        id: 'hc-1',
        name: 'UBS Central',
        cnes: '2606712',
        noLogradouro: 'Rua Principal',
        noBairro: 'Centro',
        noMunicipio: 'Palmares',
        sgUf: 'PE',
      },
    },
  },
  {
    id: 'doc-2',
    name: 'Dra. Maria Souza',
    cpf: '',
    cns: '',
    crm: '98765',
    crmState: 'PB',
    isActive: false,
    doctorSpecialties: [],
    user: null,
  },
];

describe('DoctorsList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['doctors:read', 'doctors:write', 'admin:access'] });
    mockConfirm.mockResolvedValue(true);
    mockUseDoctors.mockReturnValue({
      data: { data: sampleDoctors, total: 2 },
      isLoading: false,
      isError: false,
      error: null,
    });
  });

  it('renders loading, error, and empty states', () => {
    mockUseDoctors.mockReturnValueOnce({ data: undefined, isLoading: true, isError: false, error: null });
    const { rerender } = renderWithProviders(<DoctorsList />);
    expect(screen.getByText('Carregando...')).toBeInTheDocument();

    mockUseDoctors.mockReturnValueOnce({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('Falha na API'),
    });
    rerender(<DoctorsList />);
    expect(screen.getByText('Erro ao carregar dados')).toBeInTheDocument();
    expect(screen.getByText('Falha na API')).toBeInTheDocument();

    mockUseDoctors.mockReturnValueOnce({ data: { data: [], total: 0 }, isLoading: false, isError: false, error: null });
    rerender(<DoctorsList />);
    expect(screen.getAllByText('Nenhum médico encontrado.').length).toBeGreaterThan(0);
  });

  it('renders doctors, sorts columns, filters search/inactive, and navigates', async () => {
    const user = userEvent.setup();
    renderWithProviders(<DoctorsList />);

    expect(screen.getAllByText('Dr. Carlos Silva').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Dra. Maria Souza').length).toBeGreaterThan(0);
    expect(screen.getAllByText('CARDIOLOGIA').length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Vinculado a UBS Central/).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Sem vínculo de unidade').length).toBeGreaterThan(0);

    // Navigate to new doctor
    await user.click(screen.getByRole('button', { name: /novo médico/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors/new');

    // Sort by name (toggle to desc) then by CRM (asc)
    await user.click(screen.getByText('Nome do Médico'));
    expect(mockUseDoctors).toHaveBeenLastCalledWith(
      expect.objectContaining({ sortBy: 'name', sortOrder: 'desc' }),
    );
    await user.click(screen.getByText('CRM'));
    expect(mockUseDoctors).toHaveBeenLastCalledWith(
      expect.objectContaining({ sortBy: 'crm', sortOrder: 'asc' }),
    );

    // Toggle show inactive
    await user.click(screen.getByLabelText('Mostrar desabilitados'));
    expect(mockUseDoctors).toHaveBeenLastCalledWith(
      expect.objectContaining({ includeInactive: true }),
    );

    // Search debounce
    await user.type(screen.getByPlaceholderText(/buscar por nome/i), 'Carlos');
    await waitFor(() => {
      expect(mockUseDoctors).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'Carlos' }),
      );
    });

    // View details button
    const viewBtns = screen.getAllByTitle('Visualizar');
    await user.click(viewBtns[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/doctors/doc-1');
  });

  it('toggles active status and deletes a doctor with confirmation', async () => {
    const user = userEvent.setup();
    mockToggleDoctorActive.mockImplementation((_id, opts) => opts?.onSuccess?.());
    mockDeleteDoctor.mockImplementation((_id, opts) => opts?.onSuccess?.());

    renderWithProviders(<DoctorsList />);

    // Disable active doctor
    const disableBtns = screen.getAllByTitle('Desabilitar');
    await user.click(disableBtns[0]);
    await waitFor(() => {
      expect(mockToggleDoctorActive).toHaveBeenCalledWith('doc-1', expect.any(Object));
      expect(mockToast.success).toHaveBeenCalledWith('Médico desabilitado com sucesso!');
    });

    // Enable inactive doctor with error
    mockToggleDoctorActive.mockImplementationOnce((_id, opts) => opts?.onError?.());
    const enableBtns = screen.getAllByTitle('Habilitar');
    await user.click(enableBtns[0]);
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Erro ao habilitar médico.');
    });

    // Delete doctor
    const deleteBtns = screen.getAllByTitle('Excluir Definitivamente');
    await user.click(deleteBtns[0]);
    await waitFor(() => {
      expect(mockDeleteDoctor).toHaveBeenCalledWith('doc-1', expect.any(Object));
      expect(mockToast.success).toHaveBeenCalledWith('Médico excluído com sucesso!');
    });
  });
});

describe('DoctorDetails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['doctors:read', 'doctors:write'] });
  });

  const renderDetails = (path = '/doctors/doc-1') =>
    renderWithProviders(
      <Routes>
        <Route path="/doctors/:id" element={<DoctorDetails />} />
      </Routes>,
      { routerProps: { initialEntries: [path] } },
    );

  it('renders loading and not-found states', async () => {
    const user = userEvent.setup();
    mockUseDoctor.mockReturnValueOnce({ data: undefined, isLoading: true, error: null });
    const { rerender } = renderDetails();
    expect(screen.getByText('Carregando detalhes do médico...')).toBeInTheDocument();

    mockUseDoctor.mockReturnValueOnce({ data: null, isLoading: false, error: new Error('Not found') });
    rerender(
      <Routes>
        <Route path="/doctors/:id" element={<DoctorDetails />} />
      </Routes>,
    );
    expect(screen.getByText('Médico não encontrado')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /voltar para lista/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors');
  });

  it('renders full doctor details including specialties, procedures, and health center', async () => {
    const user = userEvent.setup();
    mockUseDoctor.mockReturnValue({
      data: {
        ...sampleDoctors[0],
        attendanceType: 'AMBOS',
        doctorProcedures: [
          { procedureId: 'p-1', procedure: { name: 'ELETROCARDIOGRAMA' } },
        ],
      },
      isLoading: false,
      error: null,
    });

    renderDetails();

    expect(screen.getAllByText('Dr. Carlos Silva').length).toBeGreaterThan(0);
    expect(screen.getByText('CRM 12345/PE')).toBeInTheDocument();
    expect(screen.getByText('Consultas e Exames')).toBeInTheDocument();
    expect(screen.getByText('CARDIOLOGIA')).toBeInTheDocument();
    expect(screen.getByText('ELETROCARDIOGRAMA')).toBeInTheDocument();
    expect(screen.getByText('UBS Central')).toBeInTheDocument();
    expect(screen.getByText(/Rua Principal, Centro, Palmares - PE/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /editar médico/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors/doc-1/edit');

    await user.click(screen.getByTitle('Voltar'));
    expect(mockNavigate).toHaveBeenCalledWith('/doctors');
  });

  it('renders inactive doctor without health center or specialties', () => {
    setTestAuth({ permissions: ['doctors:read'] });
    mockUseDoctor.mockReturnValue({
      data: {
        ...sampleDoctors[1],
        attendanceType: null,
        doctorProcedures: [],
      },
      isLoading: false,
      error: null,
    });

    renderDetails('/doctors/doc-2');

    expect(screen.getByText('Inativo')).toBeInTheDocument();
    expect(screen.getByText('Nenhuma especialidade registrada')).toBeInTheDocument();
    expect(screen.getByText('Sem Vínculo')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /editar médico/i })).not.toBeInTheDocument();
  });
});
