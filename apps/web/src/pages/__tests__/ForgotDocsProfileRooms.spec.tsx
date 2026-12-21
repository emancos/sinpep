import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'sonner';
import ForgotPassword from '../ForgotPassword';
import { DocsPage } from '../Docs/DocsPage';
import { UserProfile } from '../Profile/index';
import { CreateOrEditRoomModal } from '../Rooms/CreateOrEditRoomModal';
import { docsService } from '../../services/docs';
import { useUpdateProfile } from '../../hooks/useUsers';
import { setTestAuth } from '../../test/test-utils';

vi.mock('axios', () => {
  const mockInterceptors = { request: { use: vi.fn() }, response: { use: vi.fn() } };
  return {
    default: {
      post: vi.fn(),
      get: vi.fn(),
      interceptors: mockInterceptors,
      create: vi.fn(() => ({ interceptors: mockInterceptors })),
    },
  };
});

vi.mock('sonner', () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock('../../services/docs', () => ({
  docsService: {
    listFlowDocs: vi.fn(),
    getFlowDocHtml: vi.fn(),
  },
}));

vi.mock('../../hooks/useUsers', () => ({
  useUpdateProfile: vi.fn(),
}));

describe('ForgotPassword Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('submits email, displays success state, and handles API error', async () => {
    vi.mocked(axios.post)
      .mockResolvedValueOnce({ data: { message: 'Link enviado!' } })
      .mockRejectedValueOnce(new Error('fail'));
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const r1 = render(
      <MemoryRouter>
        <ForgotPassword />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByPlaceholderText('seu.email@exemplo.com'), {
      target: { value: 'a@b.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /enviar link/i }));

    await waitFor(() => expect(screen.getByText(/enviamos as instruções/i)).toBeInTheDocument());
    expect(toast.success).toHaveBeenCalledWith('Link enviado!');
    r1.unmount();

    render(
      <MemoryRouter>
        <ForgotPassword />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByPlaceholderText('seu.email@exemplo.com'), {
      target: { value: 'x@y.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: /enviar link/i }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    errSpy.mockRestore();
  });
});

describe('DocsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:doc');
    globalThis.URL.revokeObjectURL = vi.fn();
  });

  it('lists docs, navigates to doc viewer, opens in new tab, and handles errors', async () => {
    vi.mocked(docsService.listFlowDocs).mockResolvedValue([
      { slug: 'fluxo-oci', title: 'Gestão OCIs', category: 'PMAE', summary: 'Resumo OCI', slideCount: 10 },
    ]);
    vi.mocked(docsService.getFlowDocHtml).mockResolvedValue('<html><body>Slides</body></html>');
    const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

    render(
      <MemoryRouter initialEntries={['/docs']}>
        <Routes>
          <Route path="/docs" element={<DocsPage />} />
          <Route path="/docs/:slug" element={<DocsPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByText('Gestão OCIs')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /abrir apresentação/i }));

    await waitFor(() => expect(screen.getByTitle('Gestão OCIs')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: /abrir em nova aba/i }));
    expect(openSpy).toHaveBeenCalledWith('blob:doc', '_blank');
    openSpy.mockRestore();
  });

  it('shows empty and error states on list and doc load', async () => {
    vi.mocked(docsService.listFlowDocs).mockRejectedValueOnce({ response: { data: { message: 'Sem permissão' } } });
    const r1 = render(
      <MemoryRouter initialEntries={['/docs']}>
        <Routes>
          <Route path="/docs" element={<DocsPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText('Sem permissão')).toBeInTheDocument());
    r1.unmount();

    vi.mocked(docsService.listFlowDocs).mockResolvedValueOnce([]);
    vi.mocked(docsService.getFlowDocHtml).mockRejectedValueOnce({ response: { data: { message: 'Erro doc' } } });
    render(
      <MemoryRouter initialEntries={['/docs/missing']}>
        <Routes>
          <Route path="/docs/:slug" element={<DocsPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText('Erro doc')).toBeInTheDocument());
  });
});

describe('UserProfile Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({
      user: {
        id: 'u1',
        name: 'Maria Silva',
        email: 'maria@sinpep.local',
        phone: '83999998888',
        sisregUsername: 'msilva',
      },
      permissions: ['patients:read', 'admin:access'],
    });
  });

  it('validates inputs and submits profile update', () => {
    const mutate = vi.fn((_payload, opts) => opts.onSuccess({ avatar: null }));
    vi.mocked(useUpdateProfile).mockReturnValue({ mutate, isPending: false } as any);

    render(<UserProfile />);
    expect(screen.getByText('Maria Silva')).toBeInTheDocument();
    expect(screen.getByText('patients:read')).toBeInTheDocument();

    // Empty name validation
    fireEvent.change(screen.getByPlaceholderText('Seu nome completo'), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));
    expect(screen.getByText(/nome do usuário é obrigatório/i)).toBeInTheDocument();

    // Short password validation
    fireEvent.change(screen.getByPlaceholderText('Seu nome completo'), { target: { value: 'Maria S.' } });
    fireEvent.change(screen.getByPlaceholderText('Mínimo 6 caracteres'), { target: { value: '123' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));
    expect(screen.getByText(/pelo menos 6 caracteres/i)).toBeInTheDocument();

    // Mismatch password validation
    fireEvent.change(screen.getByPlaceholderText('Mínimo 6 caracteres'), { target: { value: '123456' } });
    fireEvent.change(screen.getByPlaceholderText('Repita a nova senha'), { target: { value: '654321' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));
    expect(screen.getByText(/não coincidem/i)).toBeInTheDocument();

    // Valid submit
    fireEvent.change(screen.getByPlaceholderText('Repita a nova senha'), { target: { value: '123456' } });
    fireEvent.change(screen.getByPlaceholderText('Ex: (61) 99999-9999'), { target: { value: '83988887777' } });
    fireEvent.change(screen.getByPlaceholderText('Deixe em branco para manter'), { target: { value: 'sispass' } });
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));

    expect(mutate).toHaveBeenCalled();
    expect(toast.success).toHaveBeenCalledWith('Perfil atualizado com sucesso!');
  });
});

describe('CreateOrEditRoomModal', () => {
  it('creates and edits a room and handles validation/errors', async () => {
    const onClose = vi.fn();
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    const { rerender } = render(
      <CreateOrEditRoomModal isOpen={false} onClose={onClose} onSubmit={onSubmit} />,
    );
    expect(screen.queryByText(/novo ambulatório/i)).not.toBeInTheDocument();

    rerender(<CreateOrEditRoomModal isOpen={true} onClose={onClose} onSubmit={onSubmit} />);
    fireEvent.change(screen.getByPlaceholderText(/ambulatório de cardiologia/i), {
      target: { value: 'Consultório 1' },
    });
    fireEvent.change(screen.getByPlaceholderText(/01, 102/i), { target: { value: '101' } });
    fireEvent.change(screen.getByPlaceholderText(/ala norte/i), { target: { value: 'Ala Sul' } });
    fireEvent.change(screen.getByPlaceholderText(/térreo/i), { target: { value: '1º' } });
    fireEvent.click(screen.getByRole('button', { name: /criar ambulatório/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith({
      name: 'Consultório 1',
      number: '101',
      sector: 'Ala Sul',
      floor: '1º',
      isActive: true,
    }));
    expect(onClose).toHaveBeenCalled();

    // Edit mode + error handling
    const onSubmitErr = vi.fn().mockRejectedValue({ response: { data: { message: 'Sala duplicada' } } });
    rerender(
      <CreateOrEditRoomModal
        isOpen={true}
        onClose={onClose}
        onSubmit={onSubmitErr}
        room={{ id: 'r1', name: 'Sala 1', number: '01', isActive: false } as any}
      />,
    );
    expect(screen.getByText(/editar ambulatório/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /salvar alterações/i }));
    await waitFor(() => expect(screen.getByText('Sala duplicada')).toBeInTheDocument());
  });
});
