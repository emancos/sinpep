import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { CreateOrEditHealthCenter } from '../Create';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';
import { toast } from 'sonner';

const mockNavigate = vi.fn();
const mockUseHealthCenter = vi.fn();
const mockCreateMutate = vi.fn();
const mockUpdateMutate = vi.fn();
const mockFetchAddressByCep = vi.fn();
const mockGetEstabelecimentos = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../../hooks/useHealthCenters', () => ({
  useHealthCenter: (...args: any[]) => mockUseHealthCenter(...args),
  useCreateHealthCenter: () => ({ mutate: mockCreateMutate, isPending: false }),
  useUpdateHealthCenter: () => ({ mutate: mockUpdateMutate, isPending: false }),
}));

vi.mock('../../../services/viacep', () => ({
  fetchAddressByCep: (...args: any[]) => mockFetchAddressByCep(...args),
}));

vi.mock('../../../services/cnes', () => ({
  getEstabelecimentos: (...args: any[]) => mockGetEstabelecimentos(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

describe('CreateOrEditHealthCenter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
    mockUseHealthCenter.mockReturnValue({ data: undefined, isLoading: false });
  });

  const renderCreate = () =>
    renderWithProviders(
      <Routes>
        <Route path="/health-centers/create" element={<CreateOrEditHealthCenter />} />
      </Routes>,
      { routerProps: { initialEntries: ['/health-centers/create'] } },
    );

  const renderEdit = (id = 'hc-1') =>
    renderWithProviders(
      <Routes>
        <Route path="/health-centers/:id/edit" element={<CreateOrEditHealthCenter />} />
      </Routes>,
      { routerProps: { initialEntries: [`/health-centers/${id}/edit`] } },
    );

  it('validates step 1, enriches via Integra-SUS, fetches ViaCEP and submits creation', async () => {
    const user = userEvent.setup();
    mockGetEstabelecimentos.mockResolvedValue({
      data: [
        {
          noFantasia: 'UBS Integra SUS',
          coCep: '58865000',
          noLogradouro: 'Rua das Flores',
          nuEndereco: '45',
          noComplemento: 'Bloco A',
          noBairro: 'Centro',
          noMunicipio: 'São Bento',
          sgUf: 'PB',
          coMunicipioIbge: '2513901',
          stExecutante: true,
          stSolicitante: true,
        },
      ],
    });
    mockCreateMutate.mockImplementation((_payload, opts) => opts.onSuccess());

    renderCreate();

    // Try advancing without required fields
    await user.click(screen.getByRole('button', { name: /Avançar/i }));
    expect(await screen.findByText(/O nome deve ter no mínimo 3 caracteres/i)).toBeInTheDocument();

    // Click Consultar Integra-SUS with invalid CNES
    await user.click(screen.getByRole('button', { name: /Consultar Integra-SUS/i }));
    expect(toast.warning).toHaveBeenCalled();

    // Fill 7-digit CNES to trigger Integra-SUS enrichment
    const cnesInput = screen.getByPlaceholderText('Ex: 1234567');
    await user.type(cnesInput, '1234567');

    await waitFor(() => {
      expect(mockGetEstabelecimentos).toHaveBeenCalledWith({ cnes: '1234567' });
    });
    expect(screen.getByPlaceholderText('Ex: UBS São Bento Centro')).toHaveValue('UBS Integra SUS');

    // Fill nurse name and advance to step 2
    await user.type(screen.getByPlaceholderText('Ex: Enf. Maria Souza'), 'Enf. Ana');
    await user.click(screen.getByRole('button', { name: /Avançar/i }));

    expect(await screen.findByText('Localização e Endereço')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ex: 58000-000')).toHaveValue('58865-000');

    // Go back and forward
    await user.click(screen.getByRole('button', { name: /Voltar/i }));
    expect(await screen.findByText('Dados de Identificação')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Avançar/i }));

    // Submit creation
    await user.click(screen.getByRole('button', { name: /Cadastrar Unidade/i }));
    await waitFor(() => {
      expect(mockCreateMutate).toHaveBeenCalled();
    });
    expect(mockNavigate).toHaveBeenCalledWith('/health-centers');
  });

  it('handles ViaCEP lookup success and error on step 2', async () => {
    const user = userEvent.setup();
    mockGetEstabelecimentos.mockResolvedValue({ data: [] });
    mockFetchAddressByCep.mockResolvedValueOnce({
      logradouro: 'Av. Principal',
      bairro: 'Centro',
      localidade: 'São Bento',
      uf: 'PB',
      ibge: '2513901',
    });

    renderCreate();

    await user.type(screen.getByPlaceholderText('Ex: UBS São Bento Centro'), 'UBS Nova');
    await user.type(screen.getByPlaceholderText('Ex: 1234567'), '7654321');
    await user.click(screen.getByRole('button', { name: /Avançar/i }));

    const cepInput = await screen.findByPlaceholderText('Ex: 58000-000');
    // Invalid CEP warning
    fireEvent.change(cepInput, { target: { value: '123' } });
    fireEvent.blur(cepInput);
    expect(toast.warning).toHaveBeenCalledWith('Formato de CEP inválido.');

    // Valid CEP lookup
    fireEvent.change(cepInput, { target: { value: '58865000' } });
    fireEvent.blur(cepInput);

    await waitFor(() => {
      expect(mockFetchAddressByCep).toHaveBeenCalledWith('58865000');
    });
    expect(screen.getByPlaceholderText('Ex: Rua das Palmeiras')).toHaveValue('Av. Principal');

    // CEP not found error
    mockFetchAddressByCep.mockRejectedValueOnce(new Error('CEP não encontrado'));
    fireEvent.blur(cepInput);
    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('CEP não encontrado.');
    });
  });

  it('renders loading and edit mode with parsed address and submits update', async () => {
    const user = userEvent.setup();
    mockUseHealthCenter.mockReturnValue({ data: undefined, isLoading: true });
    const { unmount } = renderEdit();
    expect(screen.getByText('Carregando dados da UBS...')).toBeInTheDocument();
    unmount();

    mockUseHealthCenter.mockReturnValue({
      data: {
        id: 'hc-1',
        name: 'UBS Editada',
        cnes: '1234567',
        nurseName: 'Enf. Carla',
        stSolicitante: true,
        stExecutante: true,
        address: 'Rua Alfa, 10 (Sala 2) - Centro - São Bento/PB - CEP: 58865-000',
      },
      isLoading: false,
    });
    mockUpdateMutate.mockImplementation((_args, opts) => opts.onSuccess());

    renderEdit();

    expect(await screen.findByText('Editar Unidade de Saúde')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ex: UBS São Bento Centro')).toHaveValue('UBS Editada');

    await user.click(screen.getByRole('button', { name: /Avançar/i }));
    await user.click(screen.getByRole('button', { name: /Salvar Alterações/i }));

    await waitFor(() => {
      expect(mockUpdateMutate).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'hc-1' }),
        expect.any(Object),
      );
    });
    expect(mockNavigate).toHaveBeenCalledWith('/health-centers/hc-1');
  });
});
