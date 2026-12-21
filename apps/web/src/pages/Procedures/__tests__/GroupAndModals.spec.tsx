import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GroupProceduresView } from '../GroupProceduresView';
import { GroupCreateIntegraSusModal } from '../GroupCreateIntegraSusModal';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';

const mockUseHealthCenters = vi.fn();
const mockUseExecutingOffers = vi.fn();
const mockUpdateOfferMutate = vi.fn();
const mockUpdateOfferMutateAsync = vi.fn();
const mockToggleProcMutate = vi.fn();
const mockSearchSubgroups = vi.fn();
const mockSusGroups = vi.fn();
const mockSusSubgroups = vi.fn();
const mockPreviewProcs = vi.fn();
const mockImportGroup = vi.fn();
const mockCreateGroup = vi.fn();
const mockUpdateGroup = vi.fn();

vi.mock('../../../hooks/useHealthCenters', () => ({
  useHealthCenters: (...args: any[]) => mockUseHealthCenters(...args),
}));

vi.mock('../../../hooks/useProcedures', () => ({
  useExecutingOffers: (...args: any[]) => mockUseExecutingOffers(...args),
  useUpdateExecutingOffer: () => ({
    mutate: mockUpdateOfferMutate,
    mutateAsync: mockUpdateOfferMutateAsync,
    isPending: false,
  }),
  useToggleProcedureActive: () => ({ mutate: mockToggleProcMutate, isPending: false }),
  useSearchIntegraSusSubgroups: (...args: any[]) => mockSearchSubgroups(...args),
  useIntegraSusGroups: (...args: any[]) => mockSusGroups(...args),
  useIntegraSusGroupSubgroups: (...args: any[]) => mockSusSubgroups(...args),
  useIntegraSusSubgroupProcedures: (...args: any[]) => mockPreviewProcs(...args),
  useImportProcedureGroupFromIntegraSus: () => ({ mutate: mockImportGroup, isPending: false }),
  useCreateProcedureGroup: () => ({ mutate: mockCreateGroup, isPending: false }),
  useUpdateProcedureGroup: () => ({ mutate: mockUpdateGroup, isPending: false }),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

describe('GroupProceduresView', () => {
  const refetch = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
    mockUseHealthCenters.mockReturnValue({
      data: {
        data: [
          { id: 'exec-1', name: 'Policlínica Municipal', cnes: '2606712', stExecutante: true },
          { id: 'exec-2', name: 'Hospital Local', cnes: '2606713', stExecutante: true },
        ],
      },
    });
    mockUseExecutingOffers.mockReturnValue({
      data: [
        {
          id: 'p-1',
          code: '0205020046',
          name: 'ULTRASSOM ABDOMINAL',
          minAge: 0,
          maxAge: 120,
          genderAllowed: 'AMBOS',
          isActive: true,
          requiresRegulation: true,
          isOffered: true,
          monthlyQuantity: 30,
        },
        {
          id: 'p-2',
          code: '0205020054',
          name: 'ULTRASSOM PELVICO',
          minAge: 12,
          maxAge: 90,
          genderAllowed: 'FEMININO',
          isActive: false,
          requiresRegulation: false,
          isOffered: false,
          monthlyQuantity: 0,
        },
      ],
      isLoading: false,
      refetch,
    });
  });

  it('renders procedures, toggles offers, batch toggles, and invokes navigation callbacks', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();
    const onOpenPreparation = vi.fn();
    const onOpenQuotas = vi.fn();
    const onOpenGroupQuotas = vi.fn();
    const onEditProcedure = vi.fn();
    const onAddNewProcedure = vi.fn();

    mockUpdateOfferMutate.mockImplementation((_p, opts) => opts.onSuccess());
    mockUpdateOfferMutateAsync.mockResolvedValue({});
    mockToggleProcMutate.mockImplementation((_id, opts) => opts.onSuccess());

    renderWithProviders(
      <GroupProceduresView
        groupId="grp-1"
        groupName="ULTRASSONOGRAFIA"
        onBack={onBack}
        onOpenPreparation={onOpenPreparation}
        onOpenQuotas={onOpenQuotas}
        onOpenGroupQuotas={onOpenGroupQuotas}
        onEditProcedure={onEditProcedure}
        onAddNewProcedure={onAddNewProcedure}
      />,
    );

    expect(screen.getByText('ULTRASSONOGRAFIA')).toBeInTheDocument();
    expect(screen.getAllByText('ULTRASSOM ABDOMINAL').length).toBeGreaterThan(0);

    // Toggle individual switch
    const switches = screen.getAllByRole('switch');
    await user.click(switches[0]);
    expect(mockUpdateOfferMutate).toHaveBeenCalledWith(
      expect.objectContaining({ procedureId: 'p-1', isOffered: false }),
      expect.any(Object),
    );

    // Batch enable / disable
    await user.click(screen.getByRole('button', { name: /Habilitar Todos/i }));
    await waitFor(() => expect(mockUpdateOfferMutateAsync).toHaveBeenCalled());

    await user.click(screen.getByRole('button', { name: /Desabilitar Todos/i }));

    // Toggle active checkbox & switch executing unit
    await user.click(screen.getByRole('checkbox'));
    await user.selectOptions(screen.getByRole('combobox'), 'exec-2');

    // Quick action callbacks
    await user.click(screen.getByRole('button', { name: /Cotas do Grupo/i }));
    expect(onOpenGroupQuotas).toHaveBeenCalledWith('grp-1');

    await user.click(screen.getByRole('button', { name: /Novo Procedimento/i }));
    expect(onAddNewProcedure).toHaveBeenCalledWith('grp-1');

    await user.click(screen.getAllByTitle('Editar Preparo Clínico')[0]);
    expect(onOpenPreparation).toHaveBeenCalledWith('p-1');

    await user.click(screen.getAllByTitle('Gerenciar Cotas Mensais')[0]);
    expect(onOpenQuotas).toHaveBeenCalledWith('p-1', 'exec-2');

    await user.click(screen.getAllByTitle('Editar Procedimento')[0]);
    expect(onEditProcedure).toHaveBeenCalledWith('p-1');

    await user.click(screen.getAllByTitle('Desativar Procedimento')[0]);
    expect(mockToggleProcMutate).toHaveBeenCalledWith('p-1', expect.any(Object));
  });

  it('renders loading and empty states', () => {
    mockUseExecutingOffers.mockReturnValue({ data: undefined, isLoading: true, refetch });
    const { unmount } = renderWithProviders(
      <GroupProceduresView
        groupId="grp-1"
        groupName="TESTE"
        onBack={vi.fn()}
        onOpenPreparation={vi.fn()}
        onOpenQuotas={vi.fn()}
        onEditProcedure={vi.fn()}
      />,
    );
    expect(screen.getByText('Carregando procedimentos do grupo...')).toBeInTheDocument();
    unmount();

    mockUseExecutingOffers.mockReturnValue({ data: [], isLoading: false, refetch });
    renderWithProviders(
      <GroupProceduresView
        groupId="grp-1"
        groupName="TESTE"
        onBack={vi.fn()}
        onOpenPreparation={vi.fn()}
        onOpenQuotas={vi.fn()}
        onEditProcedure={vi.fn()}
      />,
    );
    expect(screen.getByText('Nenhum procedimento vinculado a este grupo.')).toBeInTheDocument();
  });
});

describe('GroupCreateIntegraSusModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchSubgroups.mockReturnValue({
      data: [
        {
          grupo_codigo: '02',
          grupo_nome: 'DIAGNÓSTICO',
          subgrupo_codigo: '05',
          subgrupo_nome: 'ULTRASSONOGRAFIA',
        },
      ],
      isFetching: false,
    });
    mockSusGroups.mockReturnValue({
      data: [{ codigo: '02', nome: 'PROCEDIMENTOS COM FINALIDADE DIAGNÓSTICA' }],
      isFetching: false,
    });
    mockSusSubgroups.mockReturnValue({
      data: [{ subgrupo_codigo: '06', subgrupo_nome: 'TOMOGRAFIA' }],
      isFetching: false,
    });
    mockPreviewProcs.mockReturnValue({
      data: [{ co_procedimento: '0205020046', no_procedimento: 'USG ABDOME', vl_sa: 37.95 }],
      isFetching: false,
    });
  });

  it('returns null when closed', () => {
    const { container } = renderWithProviders(
      <GroupCreateIntegraSusModal isOpen={false} onClose={vi.fn()} editingGroup={null} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('searches subgroup, previews procedures and imports from Integra-SUS', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const onSuccess = vi.fn();
    mockImportGroup.mockImplementation((_payload, opts) =>
      opts.onSuccess({ group: { name: 'ULTRASSONOGRAFIA' }, importedCount: 5 }),
    );

    renderWithProviders(
      <GroupCreateIntegraSusModal
        isOpen={true}
        onClose={onClose}
        editingGroup={null}
        onSuccess={onSuccess}
      />,
    );

    const searchInput = screen.getByPlaceholderText(/Tomografia, Ressonância/i);
    fireEvent.change(searchInput, { target: { value: 'Ultra' } });

    await waitFor(() => {
      expect(screen.getByText('ULTRASSONOGRAFIA')).toBeInTheDocument();
    });

    await user.click(screen.getByText('ULTRASSONOGRAFIA'));
    expect(screen.getByText('Subgrupo Oficial Selecionado')).toBeInTheDocument();

    // Preview procedures
    await user.click(screen.getByText(/Visualizar procedimentos vinculados/i));
    expect(screen.getByText('USG ABDOME')).toBeInTheDocument();

    // Submit import
    await user.click(screen.getByRole('button', { name: /Importar Grupo e Procedimentos/i }));
    expect(mockImportGroup).toHaveBeenCalledWith(
      expect.objectContaining({ groupCode: '02', subgroupCode: '05', autoImportProcedures: true }),
      expect.any(Object),
    );
    expect(onSuccess).toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('supports browse tab, manual creation, and edit mode', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    mockCreateGroup.mockImplementation((_p, opts) => opts.onSuccess());
    mockUpdateGroup.mockImplementation((_p, opts) => opts.onSuccess());

    const { unmount } = renderWithProviders(
      <GroupCreateIntegraSusModal isOpen={true} onClose={onClose} editingGroup={null} />,
    );

    // Switch to browse tab and drill down
    await user.click(screen.getByRole('button', { name: /Navegar por Grupos SUS/i }));
    await user.click(screen.getByText(/02 - PROCEDIMENTOS/i));
    await user.click(screen.getByText(/06 - TOMOGRAFIA/i));
    await user.click(screen.getByText('Trocar'));

    // Manual creation
    const nameInput = screen.getByPlaceholderText(/DIAGNÓSTICO POR TOMOGRAFIA/i);
    await user.clear(nameInput);
    await user.type(nameInput, 'GRUPO MANUAL');
    await user.click(screen.getByRole('button', { name: /Cadastrar Grupo/i }));
    expect(mockCreateGroup).toHaveBeenCalledWith({ name: 'GRUPO MANUAL' }, expect.any(Object));
    unmount();

    // Edit mode
    renderWithProviders(
      <GroupCreateIntegraSusModal
        isOpen={true}
        onClose={onClose}
        editingGroup={{ id: 'grp-1', name: 'ANTIGO' }}
      />,
    );
    const editInput = screen.getByDisplayValue('ANTIGO');
    await user.clear(editInput);
    await user.type(editInput, 'NOVO NOME');
    await user.click(screen.getByRole('button', { name: /Atualizar Nome/i }));
    expect(mockUpdateGroup).toHaveBeenCalledWith(
      { id: 'grp-1', data: { name: 'NOVO NOME' } },
      expect.any(Object),
    );
  });
});
