import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HealthCentersList } from '../index';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';

const mockNavigate = vi.fn();
const mockConfirm = vi.fn();
const mockUseHealthCenters = vi.fn();
const mockDeleteMutate = vi.fn();
const mockToggleMutate = vi.fn();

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
  useHealthCenters: (...args: any[]) => mockUseHealthCenters(...args),
  useDeleteHealthCenter: () => ({ mutate: mockDeleteMutate, isPending: false }),
  useToggleHealthCenterActive: () => ({ mutate: mockToggleMutate, isPending: false }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

const sampleCenters = [
  {
    id: 'hc-1',
    name: 'UBS Central',
    cnes: '1234567',
    address: 'Rua A, 100 - Centro - São Bento/PB',
    isActive: true,
    healthAgents: [{ id: 'ag-1', name: 'Maria Agente', microArea: '01' }],
  },
  {
    id: 'hc-2',
    name: 'UBS Inativa',
    cnes: null,
    address: null,
    isActive: false,
    healthAgents: [],
  },
];

describe('HealthCentersList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access', 'health-centers:write'] });
    mockUseHealthCenters.mockReturnValue({
      data: { data: sampleCenters, total: 2 },
      isLoading: false,
      isError: false,
      error: null,
    });
  });

  it('renders loading and error states', () => {
    mockUseHealthCenters.mockReturnValueOnce({
      data: undefined,
      isLoading: true,
      isError: false,
      error: null,
    });

    const { rerender } = renderWithProviders(<HealthCentersList />);
    expect(screen.getByText(/Loading/i)).toBeInTheDocument();

    mockUseHealthCenters.mockReturnValueOnce({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('Falha de rede'),
    });

    rerender(<HealthCentersList />);
    expect(screen.getByText('Falha de rede')).toBeInTheDocument();
  });

  it('renders empty state when no health centers exist', () => {
    mockUseHealthCenters.mockReturnValue({
      data: { data: [], total: 0 },
      isLoading: false,
      isError: false,
      error: null,
    });

    renderWithProviders(<HealthCentersList />);
    expect(screen.getAllByText('Nenhuma Unidade Básica de Saúde cadastrada.').length).toBeGreaterThan(0);
  });

  it('renders list, navigates, sorts, searches and toggles inactive filter', async () => {
    const user = userEvent.setup();
    renderWithProviders(<HealthCentersList />);

    expect(screen.getAllByText('UBS Central').length).toBeGreaterThan(0);
    expect(screen.getAllByText('UBS Inativa').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Não informado').length).toBeGreaterThan(0);

    // Click Nova UBS
    await user.click(screen.getByRole('button', { name: /Nova UBS/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/health-centers/create');

    // Sort by name (desc) and by cnes (asc)
    await user.click(screen.getByText('UBS'));
    await user.click(screen.getByText('CNES'));
    await user.click(screen.getByText('Localização / Endereço'));

    // Toggle show inactive
    const checkbox = screen.getByRole('checkbox');
    await user.click(checkbox);
    expect(mockUseHealthCenters).toHaveBeenLastCalledWith(
      expect.objectContaining({ includeInactive: true }),
    );

    // Search with debounce and see matching agent badge
    const searchInput = screen.getByPlaceholderText(/Buscar por nome, CNES ou endereço/i);
    fireEvent.change(searchInput, { target: { value: 'Maria' } });

    await waitFor(() => {
      expect(mockUseHealthCenters).toHaveBeenCalledWith(
        expect.objectContaining({ search: 'Maria' }),
      );
    });
    expect(screen.getAllByText(/Agente: Maria Agente/i).length).toBeGreaterThan(0);

    // Navigate to details with search param & edit
    await user.click(screen.getAllByRole('button', { name: 'Visualizar' })[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/health-centers/hc-1?search=Maria');

    await user.click(screen.getAllByRole('button', { name: 'Editar' })[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/health-centers/hc-1/edit');
  });

  it('handles toggle active and delete confirmations (success and error)', async () => {
    const user = userEvent.setup();
    mockConfirm.mockResolvedValue(true);
    mockToggleMutate.mockImplementation((_id, opts) => opts.onSuccess());
    mockDeleteMutate.mockImplementation((_id, opts) => opts.onSuccess());

    renderWithProviders(<HealthCentersList />);

    const disableButtons = screen.getAllByTitle('Desabilitar');
    await user.click(disableButtons[0]);
    expect(mockConfirm).toHaveBeenCalled();
    expect(mockToggleMutate).toHaveBeenCalledWith('hc-1', expect.any(Object));

    const enableButtons = screen.getAllByTitle('Habilitar');
    await user.click(enableButtons[0]);
    expect(mockToggleMutate).toHaveBeenCalledWith('hc-2', expect.any(Object));

    const deleteButtons = screen.getAllByTitle('Excluir Definitivamente');
    await user.click(deleteButtons[0]);
    expect(mockDeleteMutate).toHaveBeenCalledWith('hc-1', expect.any(Object));

    // Error branches
    mockToggleMutate.mockImplementation((_id, opts) => opts.onError());
    mockDeleteMutate.mockImplementation((_id, opts) => opts.onError());
    await user.click(disableButtons[0]);
    await user.click(deleteButtons[0]);
  });
});
