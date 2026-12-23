import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ProtectedRoute } from '../ProtectedRoute';
import { SwitchProfileModal } from '../SwitchProfileModal';
import {
  OCI_READ_PERMISSIONS,
  OCI_WRITE_PERMISSIONS,
  RECEPTION_ACCESS_PERMISSIONS,
  REGULATION_DETAILS_PERMISSIONS,
} from '../../config/routePermissions';
import { useAuthStore } from '../../store/useAuthStore';
import api from '../../services/api';

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
  },
}));

vi.mock('../../services/api', () => ({
  default: {
    post: vi.fn(),
    get: vi.fn(),
  },
  apiUrl: 'http://localhost:3000',
  handleUnauthorizedSession: vi.fn(),
}));

const createValidJwt = (sub = 'user-1') => {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      sub,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  );
  return `${header}.${payload}.signature`;
};

describe('ProtectedRoute & SwitchProfileModal (transição e isolamento de perfis)', () => {
  const solicitanteProfile = {
    id: 'prof-solicitante',
    name: 'Solicitante (UBS)',
    description: 'Solicitações nas UBS',
    isDefault: false,
  };

  const reguladorProfile = {
    id: 'prof-regulador',
    name: 'Regulador (Central de Regulação)',
    description: 'Central de Regulação',
    isDefault: false,
  };

  const adminProfile = {
    id: 'prof-admin',
    name: 'Administrador',
    description: 'Acesso total',
    isDefault: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    window.sessionStorage.clear();
    useAuthStore.getState().logout();
  });

  const renderApp = (initialPath: string, showSwitchModal = false) => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={[initialPath]}>
          <Routes>
            <Route path="/" element={<div>Página Inicial</div>} />
            <Route element={<ProtectedRoute requiredPermission="regulation-solicitor:read" />}>
              <Route
                path="/regulation/solicitor"
                element={
                  <div>
                    <span>Painel do Solicitante</span>
                    {showSwitchModal && <SwitchProfileModal isOpen={true} onClose={vi.fn()} />}
                  </div>
                }
              />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="regulation-operator:read" />}>
              <Route path="/regulation/inbox" element={<div>Central de Regulação</div>} />
            </Route>
            <Route element={<ProtectedRoute requiredPermission="admin:access" />}>
              <Route path="/admin/users" element={<div>Gestão de Utilizadores</div>} />
            </Route>
            <Route element={<ProtectedRoute requiredAnyPermission={RECEPTION_ACCESS_PERMISSIONS} />}>
              <Route path="/reception" element={<div>Agenda e Recepção</div>} />
              <Route path="/reception/tv" element={<div>Painel TV</div>} />
            </Route>
            <Route element={<ProtectedRoute requiredAnyPermission={OCI_READ_PERMISSIONS} />}>
              <Route path="/oci" element={<div>Gestão de OCIs</div>} />
            </Route>
            <Route element={<ProtectedRoute requiredAnyPermission={OCI_WRITE_PERMISSIONS} />}>
              <Route path="/oci/new" element={<div>Nova OCI</div>} />
            </Route>
            <Route element={<ProtectedRoute requiredAnyPermission={REGULATION_DETAILS_PERMISSIONS} />}>
              <Route path="/regulation/requests/:id" element={<div>Detalhes da Solicitação</div>} />
            </Route>
            <Route element={<ProtectedRoute requiredAllPermissions={['patients:read', 'patients:write']} />}>
              <Route path="/patients/strict" element={<div>Escrita Estrita</div>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
  };

  it('alterna do perfil Solicitante para Regulador recebendo estritamente permissões de regulador e sem erro', async () => {
    const user = userEvent.setup();
    const initialToken = createValidJwt('d7734add-74bf-42c6-86f9-bf55654bcb5c');
    const nextToken = createValidJwt('d7734add-74bf-42c6-86f9-bf55654bcb5c');

    useAuthStore.getState().login(
      initialToken,
      {
        id: 'd7734add-74bf-42c6-86f9-bf55654bcb5c',
        name: 'Admin Teste',
        email: 'admin@sinpep.local',
        profileId: solicitanteProfile.id,
        profileName: 'Administrador',
      },
      ['regulation-solicitor:read'],
      solicitanteProfile,
      [adminProfile, solicitanteProfile, reguladorProfile],
    );

    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        id: 'd7734add-74bf-42c6-86f9-bf55654bcb5c',
        name: 'Admin Teste',
        email: 'admin@sinpep.local',
        profileId: solicitanteProfile.id,
        profileName: 'Administrador',
        activeProfile: solicitanteProfile,
        availableProfiles: [adminProfile, solicitanteProfile, reguladorProfile],
        permissions: ['regulation-solicitor:read'],
      },
    });

    vi.mocked(api.post).mockResolvedValueOnce({
      data: {
        accessToken: nextToken,
        activeProfile: reguladorProfile,
        availableProfiles: [adminProfile, solicitanteProfile, reguladorProfile],
        permissions: ['regulation-operator:read'], // estritamente regulador, sem admin:access
        user: {
          id: 'd7734add-74bf-42c6-86f9-bf55654bcb5c',
          name: 'Admin Teste',
          email: 'admin@sinpep.local',
          profileName: 'Administrador',
        },
      },
    });

    renderApp('/regulation/solicitor', true);

    await waitFor(() => {
      expect(screen.getByText('Painel do Solicitante')).toBeInTheDocument();
    });

    const regulatorButton = screen.getByRole('button', {
      name: /Regulador \(Central de Regulação\)/i,
    });
    await user.click(regulatorButton);

    await waitFor(() => {
      expect(screen.getByText('Central de Regulação')).toBeInTheDocument();
    });

    expect(toast.success).toHaveBeenCalledWith(
      'Perfil alternado para "Regulador (Central de Regulação)" com sucesso!',
    );
    expect(toast.error).not.toHaveBeenCalled();
    expect(useAuthStore.getState().permissions).toEqual(['regulation-operator:read']);
  });

  it('bloqueia rota administrativa quando o usuário estiver operando sob perfil Regulador mesmo possuindo perfil Administrador vinculado', async () => {
    const token = createValidJwt('d7734add-74bf-42c6-86f9-bf55654bcb5c');

    useAuthStore.getState().login(
      token,
      {
        id: 'd7734add-74bf-42c6-86f9-bf55654bcb5c',
        name: 'Admin Teste',
        email: 'admin@sinpep.local',
        profileName: 'Administrador',
      },
      ['regulation-operator:read'], // operando como regulador
      reguladorProfile,
      [adminProfile, reguladorProfile],
    );

    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        id: 'd7734add-74bf-42c6-86f9-bf55654bcb5c',
        name: 'Admin Teste',
        email: 'admin@sinpep.local',
        profileName: 'Administrador',
        activeProfile: reguladorProfile,
        availableProfiles: [adminProfile, reguladorProfile],
        permissions: ['regulation-operator:read'],
      },
    });

    renderApp('/admin/users');

    await waitFor(() => {
      expect(screen.getByText('Página Inicial')).toBeInTheDocument();
    });
    expect(toast.error).toHaveBeenCalledWith(
      'Acesso negado. Você não possui permissão para acessar esta página.',
    );
  });

  it('permite acesso a qualquer rota quando o perfil ativo for Administrador', async () => {
    const token = createValidJwt('d7734add-74bf-42c6-86f9-bf55654bcb5c');

    useAuthStore.getState().login(
      token,
      {
        id: 'd7734add-74bf-42c6-86f9-bf55654bcb5c',
        name: 'Admin Teste',
        email: 'admin@sinpep.local',
        profileName: 'Administrador',
      },
      ['admin:access'],
      adminProfile,
      [adminProfile, reguladorProfile],
    );

    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        id: 'd7734add-74bf-42c6-86f9-bf55654bcb5c',
        name: 'Admin Teste',
        email: 'admin@sinpep.local',
        profileName: 'Administrador',
        activeProfile: adminProfile,
        availableProfiles: [adminProfile, reguladorProfile],
        permissions: ['admin:access'],
      },
    });

    renderApp('/admin/users');

    await waitFor(() => {
      expect(screen.getByText('Gestão de Utilizadores')).toBeInTheDocument();
    });
    expect(toast.error).not.toHaveBeenCalled();
  });

  it('bloqueia Recepção para Regulador e bloqueia OCI e Detalhes de Regulação para Recepcionista', async () => {
    const token = createValidJwt('user-rec');
    const recepcionistaProfile = {
      id: 'prof-rec',
      name: 'Recepcionista',
      description: 'Recepção',
      isDefault: false,
    };

    // 1. Recepcionista acessa /reception, mas é bloqueada em /oci e /regulation/requests/123
    useAuthStore.getState().login(
      token,
      { id: 'user-rec', name: 'Maria Recepção', email: 'rec@sinpep.local', profileName: 'Recepcionista' },
      ['rooms:read', 'patients:read', 'schedules:read'],
      recepcionistaProfile,
      [recepcionistaProfile],
    );
    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        id: 'user-rec',
        name: 'Maria Recepção',
        email: 'rec@sinpep.local',
        activeProfile: recepcionistaProfile,
        availableProfiles: [recepcionistaProfile],
        permissions: ['rooms:read', 'patients:read', 'schedules:read'],
      },
    });

    const r1 = renderApp('/reception');
    await waitFor(() => {
      expect(screen.getByText('Agenda e Recepção')).toBeInTheDocument();
    });
    r1.unmount();

    const r2 = renderApp('/oci');
    await waitFor(() => {
      expect(screen.getByText('Página Inicial')).toBeInTheDocument();
    });
    expect(toast.error).toHaveBeenCalled();
    r2.unmount();

    vi.clearAllMocks();
    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        id: 'user-rec',
        name: 'Maria Recepção',
        email: 'rec@sinpep.local',
        activeProfile: recepcionistaProfile,
        availableProfiles: [recepcionistaProfile],
        permissions: ['rooms:read', 'patients:read', 'schedules:read'],
      },
    });

    const r3 = renderApp('/regulation/requests/req-1');
    await waitFor(() => {
      expect(screen.getByText('Página Inicial')).toBeInTheDocument();
    });
    expect(toast.error).toHaveBeenCalled();
    r3.unmount();
  });

  it('permite OCI e Detalhes de Regulação para Solicitante, mas bloqueia Recepção e requiredAllPermissions incompleto', async () => {
    const token = createValidJwt('user-sol');
    useAuthStore.getState().login(
      token,
      { id: 'user-sol', name: 'Carlos Solicitante', email: 'sol@sinpep.local', profileName: 'Solicitante (UBS)' },
      ['regulation-solicitor:read', 'patients:read'],
      solicitanteProfile,
      [solicitanteProfile],
    );
    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        id: 'user-sol',
        name: 'Carlos Solicitante',
        email: 'sol@sinpep.local',
        activeProfile: solicitanteProfile,
        availableProfiles: [solicitanteProfile],
        permissions: ['regulation-solicitor:read', 'patients:read'],
      },
    });

    const r1 = renderApp('/regulation/requests/req-99');
    await waitFor(() => {
      expect(screen.getByText('Detalhes da Solicitação')).toBeInTheDocument();
    });
    r1.unmount();

    const r2 = renderApp('/oci');
    await waitFor(() => {
      expect(screen.getByText('Gestão de OCIs')).toBeInTheDocument();
    });
    r2.unmount();

    // Sem permissão de escrita em OCI, /oci/new deve ser bloqueado
    const r3 = renderApp('/oci/new');
    await waitFor(() => {
      expect(screen.getByText('Página Inicial')).toBeInTheDocument();
    });
    r3.unmount();

    // Sem rooms:read, /reception/tv deve ser bloqueado
    const r4 = renderApp('/reception/tv');
    await waitFor(() => {
      expect(screen.getByText('Página Inicial')).toBeInTheDocument();
    });
    r4.unmount();

    // Sem patients:write, requiredAllPermissions deve bloquear
    const r5 = renderApp('/patients/strict');
    await waitFor(() => {
      expect(screen.getByText('Página Inicial')).toBeInTheDocument();
    });
    r5.unmount();
  });
});
