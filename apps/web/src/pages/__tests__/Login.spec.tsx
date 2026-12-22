import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import api from '../../services/api';
import { Login } from '../Login';

const mockNavigate = vi.fn();
const mockLoginAction = vi.fn();

vi.mock('../../services/api', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));
vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});
vi.mock('../../store/useAuthStore', () => ({
  useAuthStore: (selector: any) =>
    selector({
      login: mockLoginAction,
      token: null,
      isAuthenticated: false,
    }),
}));
vi.mock('../../contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', setTheme: vi.fn() }),
}));
vi.mock('../Login/LoginHeroBranding', () => ({
  LoginHeroBranding: () => <div data-testid="login-hero-branding" />,
}));
vi.mock('../../components/FontSizeControls', () => ({
  FontSizeControls: () => <div data-testid="font-size-controls" />,
}));

function renderLogin() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Login />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('Login Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  it('deve exibir erro quando a API retorna 401 com mensagem de credenciais inválidas', async () => {
    vi.mocked(api.post).mockRejectedValueOnce({
      response: { data: { message: 'Credenciais inválidas' } },
    });

    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByPlaceholderText('usuario@saude.gov.br'), 'teste@saude.gov.br');
    await user.type(screen.getByPlaceholderText('••••••••'), 'senhaerrada');
    await user.click(screen.getByRole('button', { name: /entrar no sistema/i }));

    expect(await screen.findByText('Credenciais inválidas')).toBeInTheDocument();
    expect(mockLoginAction).not.toHaveBeenCalled();
  });

  it('deve realizar login direto e navegar quando não há múltiplos perfis disponíveis', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        accessToken: 'fake.jwt.token',
        user: {
          id: 'u-1',
          name: 'Usuário Teste',
          email: 'teste@saude.gov.br',
          permissions: ['patients:read'],
        },
        activeProfile: { id: 'p-1', name: 'Recepção' },
        availableProfiles: [],
        permissions: ['patients:read'],
      },
    });

    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByPlaceholderText('usuario@saude.gov.br'), 'teste@saude.gov.br');
    await user.type(screen.getByPlaceholderText('••••••••'), 'SenhaForte123!');
    await user.click(screen.getByRole('button', { name: /entrar no sistema/i }));

    await waitFor(() => {
      expect(mockLoginAction).toHaveBeenCalledWith(
        'fake.jwt.token',
        expect.objectContaining({ id: 'u-1' }),
        ['patients:read'],
        { id: 'p-1', name: 'Recepção' },
        [],
      );
      expect(mockNavigate).toHaveBeenCalledWith('/', { replace: true });
    });
  });

  it('deve transicionar para a etapa de seleção de perfil quando availableProfiles é retornado', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        accessToken: 'fake.jwt.token',
        user: {
          id: 'u-2',
          name: 'Operador Multiperfil',
          email: 'multi@saude.gov.br',
        },
        activeProfile: { id: 'p-reg', name: 'Regulador' },
        availableProfiles: [
          { id: 'p-reg', name: 'Regulador' },
          { id: 'p-sol', name: 'Solicitante' },
        ],
        permissions: ['regulation-operator:read'],
      },
    });

    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByPlaceholderText('usuario@saude.gov.br'), 'multi@saude.gov.br');
    await user.type(screen.getByPlaceholderText('••••••••'), 'SenhaForte123!');
    await user.click(screen.getByRole('button', { name: /entrar no sistema/i }));

    expect(await screen.findByText('Regulador')).toBeInTheDocument();
    expect(screen.getByText('Solicitante')).toBeInTheDocument();
  });
});
