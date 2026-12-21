import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CommandPalette } from '../CommandPalette';
import { NotificationBell } from '../NotificationBell';
import { SwitchProfileModal } from '../SwitchProfileModal';
import { SwitchHealthCenterModal } from '../SwitchHealthCenterModal';
import { useAuthStore } from '../../store/useAuthStore';
import api from '../../services/api';
import { toast } from 'sonner';
import { useRequests } from '../../hooks/useRequests';
import { useNotifications } from '../../hooks/useSisregOfficial';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock('../../hooks/useRequests', () => ({
  useRequests: vi.fn(),
}));

vi.mock('../../hooks/useSisregOfficial', () => ({
  useNotifications: vi.fn(),
}));

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

describe('Navigation & Session Modals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    useAuthStore.setState({
      token: 'tok-1',
      user: { id: 'u1', name: 'Dr. Teste', email: 'teste@sinpep.local', isMunicipalRegulator: false },
      permissions: [],
      activeProfile: null,
      availableProfiles: [],
      activeHealthCenter: null,
      availableHealthCenters: [],
      isAuthenticated: true,
      isSwitchingProfile: false,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('CommandPalette', () => {
    it('returns null when closed', () => {
      const { container } = render(
        <MemoryRouter>
          <CommandPalette isOpen={false} onClose={vi.fn()} />
        </MemoryRouter>,
      );
      expect(container.firstChild).toBeNull();
    });

    it('renders shortcuts for admin, filters by query, and supports keyboard navigation', () => {
      useAuthStore.setState({
        activeProfile: { id: 'p-admin', name: 'Administrador' },
        permissions: ['admin:access'],
      });
      const onClose = vi.fn();

      render(
        <MemoryRouter>
          <CommandPalette isOpen={true} onClose={onClose} />
        </MemoryRouter>,
      );

      expect(screen.getByRole('dialog', { name: 'Busca Global' })).toBeInTheDocument();
      expect(screen.getByText('Dashboard Principal')).toBeInTheDocument();
      expect(screen.getByText('Agenda & Recepção')).toBeInTheDocument();

      const input = screen.getByPlaceholderText(/Buscar paciente/i);

      // ArrowDown, ArrowUp, Enter selects first item (Dashboard Principal)
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      fireEvent.keyDown(input, { key: 'ArrowUp' });
      fireEvent.keyDown(input, { key: 'Enter' });

      expect(onClose).toHaveBeenCalledTimes(1);
      expect(mockNavigate).toHaveBeenCalledWith('/');

      // Filter to BPA shortcut
      fireEvent.change(input, { target: { value: 'bpa' } });
      expect(screen.getByText('Produção BPA (DATASUS)')).toBeInTheDocument();

      // Hover & click
      fireEvent.mouseEnter(screen.getByText('Produção BPA (DATASUS)'));
      fireEvent.click(screen.getByText('Produção BPA (DATASUS)'));
      expect(mockNavigate).toHaveBeenCalledWith('/bpa');

      // Empty state when no match
      fireEvent.change(input, { target: { value: 'zzzzz-no-match' } });
      expect(screen.getByText(/Nenhum resultado encontrado/)).toBeInTheDocument();

      // Escape closes
      fireEvent.keyDown(input, { key: 'Escape' });
      expect(onClose).toHaveBeenCalledTimes(3);
    });

    it('performs debounced remote search for patients and regulation requests', async () => {
      vi.useFakeTimers();
      useAuthStore.setState({
        permissions: ['patients:read', 'regulation-operator:read'],
        activeProfile: { id: 'p-op', name: 'Regulador' },
      });

      vi.mocked(api.get).mockImplementation((url: string) => {
        if (url === '/patients') {
          return Promise.resolve({
            data: {
              data: [{ id: 'pat-1', name: 'Maria Silva', cpf: '111.222.333-44', cns: '700001' }],
            },
          });
        }
        if (url === '/regulation/inbox') {
          return Promise.resolve({
            data: {
              data: [
                {
                  id: 'req-9',
                  protocolNumber: 'SB-2026-009',
                  patient: { name: 'Maria Silva' },
                  procedure: { name: 'Raio-X' },
                  status: 'PENDENTE_REGULACAO',
                },
              ],
            },
          });
        }
        return Promise.resolve({ data: { data: [] } });
      });

      const onClose = vi.fn();
      render(
        <MemoryRouter>
          <CommandPalette isOpen={true} onClose={onClose} />
        </MemoryRouter>,
      );

      const input = screen.getByPlaceholderText(/Buscar paciente/i);
      fireEvent.change(input, { target: { value: 'Maria' } });

      await act(async () => {
        vi.advanceTimersByTime(300);
        await Promise.resolve();
      });

      expect(api.get).toHaveBeenCalledWith('/patients', { params: { search: 'Maria', limit: 4 } });
      expect(api.get).toHaveBeenCalledWith('/regulation/inbox', { params: { search: 'Maria', limit: 4 } });
      expect(screen.getByText('Maria Silva')).toBeInTheDocument();
      expect(screen.getByText('SB-2026-009 — Maria Silva')).toBeInTheDocument();

      fireEvent.click(screen.getByText('Maria Silva'));
      expect(mockNavigate).toHaveBeenCalledWith('/patients/pat-1');
      expect(onClose).toHaveBeenCalled();
    });
  });

  describe('NotificationBell', () => {
    it('renders unread count, displays system and request notifications across statuses, and clears them', () => {
      const recent = new Date(Date.now() + 60_000).toISOString();
      const createdSame = new Date(Date.now() + 30_000).toISOString();

      vi.mocked(useNotifications).mockReturnValue({
        data: [
          {
            id: 'sys-1',
            title: 'Extração Concluída',
            message: '12 novas fichas sincronizadas',
            createdAt: recent,
            link: '/sisreg/official',
          },
        ],
      } as any);

      vi.mocked(useRequests).mockReturnValue({
        data: {
          data: [
            {
              id: 'r1',
              code: 42,
              status: 'SCHEDULED',
              createdAt: '2026-01-01T10:00:00Z',
              updatedAt: recent,
              patient: { name: 'João Pedro' },
              requestingHealthCenter: { name: 'UBS Centro' },
            },
            {
              id: 'r2',
              code: 43,
              status: 'PENDING_REGULATION',
              createdAt: createdSame,
              updatedAt: createdSame,
              patient: { name: 'Ana Clara' },
            },
            {
              id: 'r3',
              code: 44,
              status: 'RETURNED',
              createdAt: '2026-01-01T08:00:00Z',
              updatedAt: recent,
              patient: { name: 'Carlos Lima' },
            },
            {
              id: 'r4',
              code: 45,
              status: 'DENIED',
              createdAt: '2026-01-01T07:00:00Z',
              updatedAt: recent,
              patient: { name: 'Lucia Alves' },
            },
          ],
        },
      } as any);

      render(
        <MemoryRouter>
          <NotificationBell />
        </MemoryRouter>,
      );

      const bellBtn = screen.getByRole('button', { name: 'Notificações' });
      expect(bellBtn).toHaveTextContent('5');

      // Open dropdown
      fireEvent.click(bellBtn);
      expect(screen.getByText('5 novas')).toBeInTheDocument();
      expect(screen.getByText('Extração Concluída')).toBeInTheDocument();
      expect(screen.getByText('Solicitação agendada')).toBeInTheDocument();
      expect(screen.getByText('Nova solicitação')).toBeInTheDocument();
      expect(screen.getByText('Solicitação devolvida')).toBeInTheDocument();
      expect(screen.getByText('Solicitação negada')).toBeInTheDocument();
      expect(screen.getByText('#00042')).toBeInTheDocument();
      expect(screen.getByText('UBS Centro')).toBeInTheDocument();

      // Clear notifications
      fireEvent.click(screen.getByText('Limpar Lidas'));
      expect(localStorage.getItem('clearedNotificationsAt')).toBeTruthy();

      // Toggle closed updates lastCheckedNotifications
      fireEvent.click(bellBtn);
      expect(localStorage.getItem('lastCheckedNotifications')).toBeTruthy();
    });

    it('renders empty state when there are no notifications', () => {
      vi.mocked(useNotifications).mockReturnValue({ data: [] } as any);
      vi.mocked(useRequests).mockReturnValue({ data: { data: [] } } as any);

      render(
        <MemoryRouter>
          <NotificationBell />
        </MemoryRouter>,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Notificações' }));
      expect(screen.getByText('Nenhuma notificação encontrada')).toBeInTheDocument();
    });
  });

  describe('SwitchProfileModal', () => {
    it('returns null when closed and renders empty message when no profiles', () => {
      const qc = createQueryClient();
      const { rerender, container } = render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <SwitchProfileModal isOpen={false} onClose={vi.fn()} />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      expect(container.firstChild).toBeNull();

      rerender(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <SwitchProfileModal isOpen={true} onClose={vi.fn()} />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      expect(screen.getByText(/Nenhum perfil adicional disponível/)).toBeInTheDocument();
    });

    it('switches profile, updates store, navigates to role route, and handles errors', async () => {
      const qc = createQueryClient();
      const onClose = vi.fn();

      useAuthStore.setState({
        activeProfile: { id: 'p1', name: 'Administrador', isDefault: true },
        availableProfiles: [
          { id: 'p1', name: 'Administrador', description: 'Acesso total', isDefault: true },
          { id: 'p2', name: 'Solicitante UBS', description: 'Pedidos UBS' },
          { id: 'p3', name: 'Médico', description: 'Atendimento clínico' },
          { id: 'p4', name: 'Recepcionista', description: 'Recepção' },
          { id: 'p5', name: 'Regulador Central', description: 'Triagem' },
        ],
      });

      vi.mocked(api.post).mockResolvedValueOnce({
        data: {
          accessToken: 'new-token',
          permissions: ['regulation-solicitor:read'],
          activeProfile: { id: 'p2', name: 'Solicitante UBS' },
          user: { id: 'u1', name: 'Dr. Teste', email: 'teste@sinpep.local' },
          activeHealthCenter: { id: 'hc1', name: 'UBS Norte', cnes: '1234567' },
        },
      });

      render(
        <QueryClientProvider client={qc}>
          <MemoryRouter initialEntries={['/users']}>
            <SwitchProfileModal isOpen={true} onClose={onClose} />
          </MemoryRouter>
        </QueryClientProvider>,
      );

      // Clicking already active profile closes without API call
      fireEvent.click(screen.getByText('Administrador'));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(api.post).not.toHaveBeenCalled();

      // Clicking Solicitante UBS triggers API call and redirects from /users to /regulation/solicitor
      fireEvent.click(screen.getByText('Solicitante UBS'));

      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith('/auth/select-profile', { profileId: 'p2' });
        expect(mockNavigate).toHaveBeenCalledWith('/regulation/solicitor', { replace: true });
        expect(toast.success).toHaveBeenCalledWith(expect.stringContaining('Solicitante UBS'));
      });
      expect(useAuthStore.getState().activeProfile?.id).toBe('p2');
      expect(useAuthStore.getState().activeHealthCenter?.id).toBe('hc1');

      // Error handling when switching to Médico
      vi.mocked(api.post).mockRejectedValueOnce({
        response: { data: { message: 'Perfil indisponível' } },
      });
      fireEvent.click(screen.getByText('Médico'));

      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('Perfil indisponível');
      });
    });
  });

  describe('SwitchHealthCenterModal', () => {
    it('returns null when closed, shows regulator banner, filters >5 centers, and switches unit', async () => {
      const qc = createQueryClient();
      const onClose = vi.fn();

      const centers = [
        { id: 'hc1', name: 'UBS Centro', cnes: '1111111', isDefault: true },
        { id: 'hc2', name: 'UBS Norte', cnes: '2222222' },
        { id: 'hc3', name: 'UBS Sul', cnes: '3333333' },
        { id: 'hc4', name: 'UBS Leste', cnes: '4444444' },
        { id: 'hc5', name: 'UBS Oeste', cnes: '5555555' },
        { id: 'hc6', name: 'Policlínica Municipal', cnes: '6666666' },
      ];

      useAuthStore.setState({
        user: { id: 'u1', name: 'Regulador', email: 'reg@sinpep.local', isMunicipalRegulator: true },
        activeHealthCenter: centers[0],
        availableHealthCenters: centers,
      });

      const { rerender, container } = render(
        <QueryClientProvider client={qc}>
          <SwitchHealthCenterModal isOpen={false} onClose={onClose} />
        </QueryClientProvider>,
      );
      expect(container.firstChild).toBeNull();

      rerender(
        <QueryClientProvider client={qc}>
          <SwitchHealthCenterModal isOpen={true} onClose={onClose} />
        </QueryClientProvider>,
      );

      expect(screen.getByText(/Regulador Central Geral:/)).toBeInTheDocument();

      // Clicking active center closes without API call
      fireEvent.click(screen.getByText('UBS Centro'));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(api.post).not.toHaveBeenCalled();

      // Search input visible (>5 centers)
      const searchInput = screen.getByPlaceholderText(/Buscar unidade por nome ou CNES/i);
      fireEvent.change(searchInput, { target: { value: '6666666' } });
      expect(screen.getByText('Policlínica Municipal')).toBeInTheDocument();
      expect(screen.queryByText('UBS Norte')).not.toBeInTheDocument();

      // Empty filter result
      fireEvent.change(searchInput, { target: { value: 'inexistente' } });
      expect(screen.getByText('Nenhuma unidade de saúde encontrada.')).toBeInTheDocument();

      // Select Policlínica Municipal
      fireEvent.change(searchInput, { target: { value: 'Policlínica' } });
      vi.mocked(api.post).mockResolvedValueOnce({
        data: {
          accessToken: 'tok-hc6',
          activeHealthCenter: centers[5],
        },
      });

      fireEvent.click(screen.getByText('Policlínica Municipal'));
      await waitFor(() => {
        expect(api.post).toHaveBeenCalledWith('/auth/select-health-center', { healthCenterId: 'hc6' });
        expect(toast.success).toHaveBeenCalledWith('Unidade ativa alterada para: Policlínica Municipal');
        expect(onClose).toHaveBeenCalledTimes(2);
      });
      expect(useAuthStore.getState().activeHealthCenter?.id).toBe('hc6');

      // Error flow
      fireEvent.change(searchInput, { target: { value: '' } });
      vi.mocked(api.post).mockRejectedValueOnce({
        response: { data: { message: 'Sem vínculo com unidade' } },
      });
      fireEvent.click(screen.getByText('UBS Norte'));
      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('Sem vínculo com unidade');
      });
    });
  });
});
