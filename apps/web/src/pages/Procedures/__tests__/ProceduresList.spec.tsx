import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { ProceduresList } from '../index';
import { CreateOrEditProcedure } from '../Create';
import { ProcedureDetails } from '../Details';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';
import { toast } from 'sonner';

const mockNavigate = vi.fn();
const mockConfirm = vi.fn();
const mockUseProcedures = vi.fn();
const mockUseProcedure = vi.fn();
const mockUseProcedureGroups = vi.fn();
const mockDeleteProcedure = vi.fn();
const mockToggleProcedure = vi.fn();
const mockDeleteGroup = vi.fn();
const mockToggleGroup = vi.fn();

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

vi.mock('../../../hooks/useProcedures', () => ({
  useProcedures: (...args: any[]) => mockUseProcedures(...args),
  useProcedure: (...args: any[]) => mockUseProcedure(...args),
  useProcedureGroups: (...args: any[]) => mockUseProcedureGroups(...args),
  useDeleteProcedure: () => ({ mutate: mockDeleteProcedure, isPending: false }),
  useToggleProcedureActive: () => ({ mutate: mockToggleProcedure, isPending: false }),
  useDeleteProcedureGroup: () => ({ mutate: mockDeleteGroup, isPending: false }),
  useToggleProcedureGroupActive: () => ({ mutate: mockToggleGroup, isPending: false }),
}));

vi.mock('../ProcedureIntegraSusForm', () => ({
  ProcedureIntegraSusForm: ({ procedureIdProp, onSuccessProp, onBackProp }: any) => (
    <div data-testid="integra-sus-form">
      <span>proc:{procedureIdProp || 'new'}</span>
      <button onClick={onSuccessProp}>mock-success</button>
      <button onClick={onBackProp}>mock-back</button>
    </div>
  ),
}));

vi.mock('../ProcedureQuotasManager', () => ({
  ProcedureQuotasManager: ({ initialProcedureId }: any) => (
    <div data-testid="quotas-manager">quotas:{initialProcedureId}</div>
  ),
}));

vi.mock('../PreparationEditor', () => ({
  PreparationEditor: ({ procedureIdProp, onBackProp }: any) => (
    <div data-testid="preparation-editor">
      prep:{procedureIdProp}
      <button onClick={onBackProp}>prep-back</button>
    </div>
  ),
}));

vi.mock('../GroupProceduresView', () => ({
  GroupProceduresView: ({ groupId, groupName, onBack }: any) => (
    <div data-testid="group-procedures-view">
      {groupId}:{groupName}
      <button onClick={onBack}>group-back</button>
    </div>
  ),
}));

vi.mock('../GroupCreateIntegraSusModal', () => ({
  GroupCreateIntegraSusModal: ({ isOpen, editingGroup, onClose }: any) =>
    isOpen ? (
      <div data-testid="group-modal">
        {editingGroup ? `edit:${editingGroup.name}` : 'create-group'}
        <button onClick={onClose}>close-group-modal</button>
      </div>
    ) : null,
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

const sampleProcedures = [
  {
    id: 'proc-1',
    code: '0205020046',
    name: 'ULTRASSONOGRAFIA DE ABDOME TOTAL',
    minAge: 0,
    maxAge: 120,
    genderAllowed: 'AMBOS',
    requiresRegulation: true,
    isActive: true,
    procedureGroupId: null,
    procedureGroup: null,
  },
  {
    id: 'proc-2',
    code: '0206010079',
    name: 'TOMOGRAFIA DE CRANIO',
    minAge: 5,
    maxAge: 90,
    genderAllowed: 'FEMININO',
    requiresRegulation: false,
    isActive: false,
    procedureGroupId: 'grp-1',
    procedureGroup: { id: 'grp-1', name: 'TOMOGRAFIA' },
  },
];

const sampleGroups = [
  { id: 'grp-1', name: 'TOMOGRAFIA', isActive: true, _count: { procedures: 3 } },
  { id: 'grp-2', name: 'GRUPO INATIVO', isActive: false, _count: { procedures: 0 } },
];

describe('ProceduresList, CreateOrEditProcedure, ProcedureDetails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access', 'procedures:write'] });
    mockUseProcedures.mockReturnValue({
      data: { data: sampleProcedures, total: 2 },
      isLoading: false,
      isError: false,
    });
    mockUseProcedureGroups.mockReturnValue({ data: sampleGroups });
    mockUseProcedure.mockReturnValue({
      data: sampleProcedures[0],
      isLoading: false,
      isError: false,
      error: null,
    });
  });

  it('renders ProceduresList states: loading, error, empty, and populated with actions', async () => {
    const user = userEvent.setup();

    mockUseProcedures.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    const { unmount } = renderWithProviders(<ProceduresList />);
    expect(screen.getByText('Carregando procedimentos...')).toBeInTheDocument();
    unmount();

    mockUseProcedures.mockReturnValue({ data: undefined, isLoading: false, isError: true });
    const { unmount: unmount2 } = renderWithProviders(<ProceduresList />);
    expect(screen.getByText('Erro ao carregar procedimentos.')).toBeInTheDocument();
    unmount2();

    mockUseProcedures.mockReturnValue({ data: { data: [], total: 0 }, isLoading: false, isError: false });
    const { unmount: unmount3 } = renderWithProviders(<ProceduresList />);
    expect(screen.getByText('Nenhum procedimento encontrado.')).toBeInTheDocument();
    unmount3();

    mockUseProcedures.mockReturnValue({
      data: { data: sampleProcedures, total: 2 },
      isLoading: false,
      isError: false,
    });
    mockConfirm.mockResolvedValue(true);
    mockDeleteProcedure.mockImplementation((_id, opts) => opts.onSuccess());
    mockToggleProcedure.mockImplementation((_id, opts) => opts.onSuccess());

    renderWithProviders(<ProceduresList />);
    expect(screen.getAllByText('ULTRASSONOGRAFIA DE ABDOME TOTAL').length).toBeGreaterThan(0);

    // Search, filter by group, toggle inactive, sort
    fireEvent.change(screen.getByPlaceholderText(/Buscar por código ou nome/i), {
      target: { value: 'ABDOME' },
    });
    await waitFor(() =>
      expect(mockUseProcedures).toHaveBeenCalledWith(expect.objectContaining({ search: 'ABDOME' })),
    );

    await user.selectOptions(screen.getByRole('combobox'), 'grp-1');
    await user.click(screen.getByRole('checkbox'));
    await user.click(screen.getByText('Código'));
    await user.click(screen.getByText('Procedimento'));

    // Toggle active and delete unlinked procedure
    await user.click(screen.getAllByTitle('Desativar')[0]);
    expect(mockToggleProcedure).toHaveBeenCalledWith('proc-1', expect.any(Object));

    await user.click(screen.getAllByTitle('Excluir Procedimento')[0]);
    expect(mockDeleteProcedure).toHaveBeenCalledWith('proc-1', expect.any(Object));

    // Open Preparation tab
    await user.click(screen.getAllByTitle('Editar Instruções de Preparo')[0]);
    expect(screen.getByTestId('preparation-editor')).toBeInTheDocument();

    // Switch back to procedures and open Quotas
    await user.click(screen.getByRole('button', { name: /^Procedimentos$/i }));
    await user.click(screen.getAllByTitle('Gerenciar Cotas Mensais')[0]);
    expect(screen.getByTestId('quotas-manager')).toBeInTheDocument();

    // Open Importação INTEGRA SUS tab
    await user.click(screen.getByRole('button', { name: /Importação INTEGRA SUS/i }));
    expect(screen.getByTestId('integra-sus-form')).toBeInTheDocument();
  });

  it('handles Groups tab: filtering, creating, editing, toggling, deleting and opening group view', async () => {
    const user = userEvent.setup();
    mockConfirm.mockResolvedValue(true);
    mockDeleteGroup.mockImplementation((_id, opts) => opts.onSuccess());
    mockToggleGroup.mockImplementation((_id, opts) => opts.onSuccess());

    renderWithProviders(<ProceduresList />);
    await user.click(screen.getByRole('button', { name: /Grupos de Procedimentos/i }));

    expect(screen.getByText('TOMOGRAFIA')).toBeInTheDocument();
    expect(screen.getByText('GRUPO INATIVO')).toBeInTheDocument();

    // Filter only active groups
    await user.click(screen.getByRole('checkbox'));
    expect(screen.queryByText('GRUPO INATIVO')).not.toBeInTheDocument();

    // Open create group modal
    await user.click(screen.getByRole('button', { name: /Novo Grupo/i }));
    expect(screen.getByTestId('group-modal')).toHaveTextContent('create-group');
    await user.click(screen.getByText('close-group-modal'));

    // Edit group
    await user.click(screen.getByTitle('Editar Nome do Grupo'));
    expect(screen.getByTestId('group-modal')).toHaveTextContent('edit:TOMOGRAFIA');
    await user.click(screen.getByText('close-group-modal'));

    // Toggle and delete group
    await user.click(screen.getByTitle(/Desativar Grupo/i));
    expect(mockToggleGroup).toHaveBeenCalledWith('grp-1', expect.any(Object));

    await user.click(screen.getByTitle(/Excluir Grupo/i));
    expect(mockDeleteGroup).toHaveBeenCalledWith('grp-1', expect.any(Object));
  });

  it('renders CreateOrEditProcedure in create and edit modes', async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithProviders(
      <Routes>
        <Route path="/procedures/create" element={<CreateOrEditProcedure />} />
      </Routes>,
      { routerProps: { initialEntries: ['/procedures/create'] } },
    );

    expect(screen.getByText('Novo Procedimento')).toBeInTheDocument();
    expect(screen.getByText('proc:new')).toBeInTheDocument();
    await user.click(screen.getByTitle('Voltar para procedimentos'));
    expect(mockNavigate).toHaveBeenCalledWith('/procedures');
    unmount();

    renderWithProviders(
      <Routes>
        <Route path="/procedures/:id/edit" element={<CreateOrEditProcedure />} />
      </Routes>,
      { routerProps: { initialEntries: ['/procedures/proc-1/edit'] } },
    );
    expect(screen.getByText('Editar Procedimento')).toBeInTheDocument();
    expect(screen.getByText('proc:proc-1')).toBeInTheDocument();
    await user.click(screen.getByText('mock-success'));
    expect(mockNavigate).toHaveBeenCalledWith('/procedures');
  });

  it('renders ProcedureDetails loading, error, and populated views', async () => {
    const user = userEvent.setup();

    mockUseProcedure.mockReturnValue({ data: undefined, isLoading: true, isError: false, error: null });
    const { unmount } = renderWithProviders(
      <Routes>
        <Route path="/procedures/:id" element={<ProcedureDetails />} />
      </Routes>,
      { routerProps: { initialEntries: ['/procedures/proc-1'] } },
    );
    expect(screen.getByText('Carregando detalhes do procedimento...')).toBeInTheDocument();
    unmount();

    mockUseProcedure.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('Não encontrado'),
    });
    const { unmount: unmount2 } = renderWithProviders(
      <Routes>
        <Route path="/procedures/:id" element={<ProcedureDetails />} />
      </Routes>,
      { routerProps: { initialEntries: ['/procedures/proc-1'] } },
    );
    expect(screen.getByText('Não encontrado')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Voltar para Listagem/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/procedures');
    unmount2();

    mockUseProcedure.mockReturnValue({
      data: sampleProcedures[0],
      isLoading: false,
      isError: false,
      error: null,
    });
    renderWithProviders(
      <Routes>
        <Route path="/procedures/:id" element={<ProcedureDetails />} />
      </Routes>,
      { routerProps: { initialEntries: ['/procedures/proc-1'] } },
    );
    expect(screen.getAllByText('ULTRASSONOGRAFIA DE ABDOME TOTAL').length).toBeGreaterThan(0);
    expect(screen.getByText('Ambos os sexos')).toBeInTheDocument();
    expect(screen.getByText('De 0 a 120 anos')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Editar Procedimento/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/procedures/proc-1/edit');
    expect(toast.error).not.toHaveBeenCalled();
  });
});
