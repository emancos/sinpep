import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { UsersList } from '../index';
import { CreateOrEditUser } from '../Create';
import { UserDetails } from '../Details';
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

vi.mock('../../../components/CachedAvatar', () => ({
  CachedAvatar: ({ alt }: { alt?: string }) => <img alt={alt || 'avatar'} src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" />,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

const mockUseUsersQuery = vi.fn();
const mockUseUser = vi.fn();
const mockUseProfiles = vi.fn();
const mockUsePermissions = vi.fn();
const mockCreateUser = vi.fn();
const mockUpdateUser = vi.fn();
const mockDeleteUser = vi.fn();
const mockToggleUserActive = vi.fn();

vi.mock('../../../hooks/useUsers', () => ({
  useUsersQuery: (...args: any[]) => mockUseUsersQuery(...args),
  useUser: (...args: any[]) => mockUseUser(...args),
  useProfiles: () => mockUseProfiles(),
  usePermissions: () => mockUsePermissions(),
  useCreateUser: () => ({ mutate: mockCreateUser, isPending: false }),
  useUpdateUser: () => ({ mutate: mockUpdateUser, isPending: false }),
  useDeleteUser: () => ({ mutate: mockDeleteUser, isPending: false }),
  useToggleUserActive: () => ({ mutate: mockToggleUserActive, isPending: false }),
}));

const mockUseHealthCenters = vi.fn();
vi.mock('../../../hooks/useHealthCenters', () => ({
  useHealthCenters: (...args: any[]) => mockUseHealthCenters(...args),
}));

const sampleProfiles = [
  {
    id: 'prof-sol',
    name: 'Solicitante (UBS)',
    description: 'Cria solicitações',
    profilePermissions: [{ permissionId: 'perm-1' }],
  },
  {
    id: 'prof-reg',
    name: 'Regulador',
    description: 'Regula solicitações',
    profilePermissions: [{ permissionId: 'perm-2' }],
  },
];

const samplePermissions = [
  { id: 'perm-1', name: 'patients:read', description: 'Ler pacientes' },
  { id: 'perm-2', name: 'regulation:read', description: 'Ler regulação' },
  { id: 'perm-3', name: 'health-agents:read', description: 'Ler agentes' },
];

const sampleHealthCenters = [
  { id: 'hc-1', name: 'UBS Centro', cnes: '1111111', stSolicitante: true, stExecutante: false },
  { id: 'hc-2', name: 'Policlínica Municipal', cnes: '2222222', stSolicitante: false, stExecutante: true },
];

const sampleUsers = [
  {
    id: 'u-1',
    name: 'Ana Costa',
    email: 'ana@sinpep.local',
    phone: '(81) 99999-1111',
    isActive: true,
    isMunicipalRegulator: true,
    forcePasswordChange: false,
    userProfiles: [
      { id: 'up-1', profileId: 'prof-reg', isDefault: true, profile: { name: 'Regulador' } },
      { id: 'up-2', profileId: 'prof-sol', isDefault: false, profile: { name: 'Solicitante (UBS)' } },
    ],
    userHealthCenters: [
      { id: 'uhc-1', healthCenterId: 'hc-1', isDefault: true, healthCenter: { name: 'UBS Centro', cnes: '1111111' } },
      { id: 'uhc-2', healthCenterId: 'hc-2', isDefault: false, healthCenter: { name: 'Policlínica Municipal', cnes: '2222222' } },
    ],
    customPermissions: [{ permissionId: 'perm-1', isAllowed: true, permission: { name: 'patients:read' } }],
  },
  {
    id: 'u-2',
    name: 'Bruno Lima',
    email: 'bruno@sinpep.local',
    isActive: false,
    isMunicipalRegulator: false,
    forcePasswordChange: true,
    profile: { name: 'Recepcionista' },
    healthCenter: {
      name: 'UBS Norte',
      cnes: '3333333',
      noLogradouro: 'Av. Principal',
      noBairro: 'Norte',
      noMunicipio: 'Palmares',
      sgUf: 'PE',
    },
  },
];

describe('UsersList', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['users:read', 'users:write', 'admin:access'] });
    mockConfirm.mockResolvedValue(true);
    mockUseUsersQuery.mockReturnValue({
      data: sampleUsers,
      isLoading: false,
      isError: false,
      error: null,
    });
  });

  it('renders loading, error, and empty states', () => {
    mockUseUsersQuery.mockReturnValueOnce({ data: undefined, isLoading: true, isError: false, error: null });
    const { rerender } = renderWithProviders(<UsersList />);
    expect(screen.getByText('Loading')).toBeInTheDocument();

    mockUseUsersQuery.mockReturnValueOnce({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error('Erro 500'),
    });
    rerender(<UsersList />);
    expect(screen.getByText('Erro 500')).toBeInTheDocument();

    mockUseUsersQuery.mockReturnValueOnce({ data: [], isLoading: false, isError: false, error: null });
    rerender(<UsersList />);
    expect(screen.getAllByText('Nenhum utilizador encontrado.').length).toBeGreaterThan(0);
  });

  it('filters users, toggles inactive, navigates, toggles active, and deletes user', async () => {
    const user = userEvent.setup();
    mockToggleUserActive.mockImplementation((_id, opts) => opts?.onSuccess?.());
    mockDeleteUser.mockImplementation((_id, opts) => opts?.onSuccess?.());

    renderWithProviders(<UsersList />);

    expect(screen.getAllByText('Ana Costa').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Bruno Lima').length).toBeGreaterThan(0);
    expect(screen.getByText('Regulador Geral')).toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();

    // Filter by email
    const search = screen.getByPlaceholderText(/buscar por nome ou email/i);
    await user.type(search, 'bruno@');
    expect(screen.queryByText('Ana Costa')).not.toBeInTheDocument();
    expect(screen.getAllByText('Bruno Lima').length).toBeGreaterThan(0);
    await user.clear(search);

    // Show inactive
    await user.click(screen.getByLabelText('Mostrar desabilitados'));
    expect(mockUseUsersQuery).toHaveBeenLastCalledWith(true);

    // Navigate to create
    await user.click(screen.getByRole('button', { name: /novo utilizador/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/users/create');

    // View details
    await user.click(screen.getAllByTitle('Visualizar')[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/users/u-1');

    // Edit user
    await user.click(screen.getAllByTitle('Editar')[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/users/u-1/edit');

    // Toggle active
    await user.click(screen.getAllByTitle('Desabilitar')[0]);
    await waitFor(() => {
      expect(mockToggleUserActive).toHaveBeenCalledWith('u-1', expect.any(Object));
      expect(mockToast.success).toHaveBeenCalledWith('Utilizador desabilitado com sucesso!');
    });

    // Delete user
    await user.click(screen.getAllByTitle('Excluir Definitivamente')[0]);
    await waitFor(() => {
      expect(mockDeleteUser).toHaveBeenCalledWith('u-1', expect.any(Object));
      expect(mockToast.success).toHaveBeenCalledWith('Utilizador excluído definitivamente!');
    });
  });
});

describe('CreateOrEditUser', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['users:write', 'admin:access'] });
    mockUseUser.mockReturnValue({ data: undefined, isLoading: false });
    mockUseProfiles.mockReturnValue({ data: sampleProfiles, isLoading: false });
    mockUsePermissions.mockReturnValue({ data: samplePermissions, isLoading: false });
    mockUseHealthCenters.mockReturnValue({
      data: { data: sampleHealthCenters, total: 2 },
      isLoading: false,
    });
  });

  const renderForm = (path: string) =>
    renderWithProviders(
      <Routes>
        <Route path="/users/create" element={<CreateOrEditUser />} />
        <Route path="/users/:id/edit" element={<CreateOrEditUser />} />
      </Routes>,
      { routerProps: { initialEntries: [path] } },
    );

  it('creates a new user with profiles, municipal regulator, health center, and custom permission', async () => {
    const user = userEvent.setup();
    mockCreateUser.mockImplementation((_payload, opts) => opts?.onSuccess?.());

    renderForm('/users/create');

    await user.type(screen.getByPlaceholderText('Ex: João Silva'), 'Carlos Pereira');
    await user.type(screen.getByPlaceholderText('Ex: joao@exemplo.com'), 'carlos@sinpep.local');
    await user.type(screen.getByPlaceholderText('Ex: (83) 99999-9999'), '81988887777');
    expect(screen.getByPlaceholderText('Ex: (83) 99999-9999')).toHaveValue('(81) 98888-7777');

    // Try submitting without profile
    await user.click(screen.getByRole('button', { name: /cadastrar utilizador/i }));
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Selecione pelo menos um perfil de acesso.');
    });

    // Select Regulador profile -> triggers municipal regulator box & executante filter
    await user.click(screen.getByText('Regulador'));
    const regulatorCheckbox = screen.getByLabelText(/regulador central geral/i);
    await user.click(regulatorCheckbox);

    // Select Executante health center
    await user.click(screen.getByText('Policlínica Municipal'));

    // Switch filter to Todas and also select UBS Centro
    await user.click(screen.getByRole('button', { name: /todas \(2\)/i }));
    await user.click(screen.getByText('UBS Centro'));

    // Toggle a custom permission button
    const permRow = screen.getByText('Visualizar Pacientes').closest('div')?.parentElement;
    const permToggle = permRow?.querySelector('button');
    if (permToggle) await user.click(permToggle);

    // Submit form
    await user.click(screen.getByRole('button', { name: /cadastrar utilizador/i }));

    await waitFor(() => {
      expect(mockCreateUser).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Carlos Pereira',
          email: 'carlos@sinpep.local',
          profileIds: ['prof-reg'],
          defaultProfileId: 'prof-reg',
          isMunicipalRegulator: true,
        }),
        expect.any(Object),
      );
      expect(mockToast.success).toHaveBeenCalledWith('Utilizador cadastrado com sucesso!');
      expect(mockNavigate).toHaveBeenCalledWith('/users');
    });
  });

  it('loads and updates an existing user in edit mode', async () => {
    const user = userEvent.setup();
    mockUseUser.mockReturnValue({ data: sampleUsers[0], isLoading: false });
    mockUpdateUser.mockImplementation((_payload, opts) => opts?.onSuccess?.());

    renderForm('/users/u-1/edit');

    expect(screen.getByText('Editar Utilizador')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByDisplayValue('Ana Costa')).toBeInTheDocument();
    });

    const nameInput = screen.getByDisplayValue('Ana Costa');
    await user.clear(nameInput);
    await user.type(nameInput, 'Ana Costa Silva');

    await user.click(screen.getByRole('button', { name: /salvar alterações/i }));

    await waitFor(() => {
      expect(mockUpdateUser).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'u-1',
          name: 'Ana Costa Silva',
        }),
        expect.any(Object),
      );
      expect(mockToast.success).toHaveBeenCalledWith('Utilizador atualizado com sucesso!');
      expect(mockNavigate).toHaveBeenCalledWith('/users');
    });
  });

  it('shows loading spinner in edit mode while user is loading', () => {
    mockUseUser.mockReturnValue({ data: undefined, isLoading: true });
    renderForm('/users/u-1/edit');
    expect(screen.getByText('Carregando dados do utilizador...')).toBeInTheDocument();
  });
});

describe('UserDetails', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['users:read', 'users:write'] });
  });

  const renderDetails = (path = '/users/u-1') =>
    renderWithProviders(
      <Routes>
        <Route path="/users/:id" element={<UserDetails />} />
      </Routes>,
      { routerProps: { initialEntries: [path] } },
    );

  it('renders loading and not-found states', async () => {
    const user = userEvent.setup();
    mockUseUser.mockReturnValueOnce({ data: undefined, isLoading: true, error: null });
    const { rerender } = renderDetails();
    expect(screen.getByText('Carregando detalhes do usuário...')).toBeInTheDocument();

    mockUseUser.mockReturnValueOnce({ data: null, isLoading: false, error: new Error('Not found') });
    rerender(
      <Routes>
        <Route path="/users/:id" element={<UserDetails />} />
      </Routes>,
    );
    expect(screen.getByText('Usuário não encontrado')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /voltar para lista/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/users');
  });

  it('renders multi-profile, multi-health-center, and municipal regulator user details', async () => {
    const user = userEvent.setup();
    mockUseUser.mockReturnValue({ data: sampleUsers[0], isLoading: false, error: null });

    renderDetails('/users/u-1');

    expect(screen.getByText('Ana Costa')).toBeInTheDocument();
    expect(screen.getByText(/Regulador Central Geral/)).toBeInTheDocument();
    expect(screen.getByText('Senha já definida')).toBeInTheDocument();
    expect(screen.getByText('patients:read')).toBeInTheDocument();
    expect(screen.getByText('UBS Centro')).toBeInTheDocument();
    expect(screen.getByText('Principal')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /editar usuário/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/users/u-1/edit');
  });

  it('renders legacy healthCenter and global access variants', () => {
    mockUseUser.mockReturnValueOnce({ data: sampleUsers[1], isLoading: false, error: null });
    const { rerender } = renderDetails('/users/u-2');
    expect(screen.getByText('Inativo')).toBeInTheDocument();
    expect(screen.getByText('UBS Norte')).toBeInTheDocument();
    expect(screen.getByText(/Aguardando troca de senha/)).toBeInTheDocument();

    mockUseUser.mockReturnValueOnce({
      data: { id: 'u-3', name: 'Admin Global', email: 'admin@sinpep.local', isActive: true },
      isLoading: false,
      error: null,
    });
    rerender(
      <Routes>
        <Route path="/users/:id" element={<UserDetails />} />
      </Routes>,
    );
    expect(screen.getByText('Acesso Global')).toBeInTheDocument();
  });
});
