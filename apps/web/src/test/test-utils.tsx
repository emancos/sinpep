import React from 'react';
import { render, type RenderOptions } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, type MemoryRouterProps } from 'react-router-dom';
import { useAuthStore, type ActiveHealthCenter, type ActiveProfile, type User } from '../store/useAuthStore';

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        gcTime: 0,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export interface TestAuthOptions {
  token?: string | null;
  user?: User | null;
  permissions?: string[];
  activeProfile?: ActiveProfile | null;
  availableProfiles?: ActiveProfile[];
  activeHealthCenter?: ActiveHealthCenter | null;
  availableHealthCenters?: ActiveHealthCenter[];
  isAuthenticated?: boolean;
}

export function setTestAuth(options: TestAuthOptions = {}) {
  const defaultUser: User = {
    id: 'user-1',
    name: 'Usuário Teste',
    email: 'teste@sinpep.local',
    profileName: 'Administrador',
    healthCenterId: 'hc-1',
  };

  useAuthStore.setState({
    token: options.token !== undefined ? options.token : 'test-jwt-token',
    user: options.user !== undefined ? options.user : defaultUser,
    permissions: options.permissions ?? ['admin:access'],
    activeProfile:
      options.activeProfile !== undefined
        ? options.activeProfile
        : { id: 'prof-1', name: 'Administrador' },
    availableProfiles: options.availableProfiles ?? [{ id: 'prof-1', name: 'Administrador' }],
    activeHealthCenter:
      options.activeHealthCenter !== undefined
        ? options.activeHealthCenter
        : { id: 'hc-1', name: 'UBS Central', cnes: '1234567' },
    availableHealthCenters: options.availableHealthCenters ?? [
      { id: 'hc-1', name: 'UBS Central', cnes: '1234567' },
    ],
    isAuthenticated: options.isAuthenticated ?? true,
    isSwitchingProfile: false,
  });
}

export function resetTestAuth() {
  useAuthStore.setState({
    token: null,
    user: null,
    permissions: [],
    activeProfile: null,
    availableProfiles: [],
    activeHealthCenter: null,
    availableHealthCenters: [],
    isAuthenticated: false,
    isSwitchingProfile: false,
  });
}

export interface RenderWithProvidersOptions extends Omit<RenderOptions, 'wrapper'> {
  routerProps?: MemoryRouterProps;
  queryClient?: QueryClient;
  auth?: TestAuthOptions;
}

export function renderWithProviders(
  ui: React.ReactElement,
  { routerProps, queryClient, auth, ...renderOptions }: RenderWithProvidersOptions = {},
) {
  if (auth) {
    setTestAuth(auth);
  }
  const client = queryClient ?? createTestQueryClient();

  function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <MemoryRouter {...routerProps}>{children}</MemoryRouter>
      </QueryClientProvider>
    );
  }

  return {
    ...render(ui, { wrapper: Wrapper, ...renderOptions }),
    queryClient: client,
  };
}

export function createHookWrapper(queryClient?: QueryClient) {
  const client = queryClient ?? createTestQueryClient();
  return function HookWrapper({ children }: { children: React.ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}
