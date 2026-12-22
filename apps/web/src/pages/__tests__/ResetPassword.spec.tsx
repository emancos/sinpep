import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import api from '../../services/api';
import { toast } from 'sonner';
import ResetPassword from '../ResetPassword';

const mockNavigate = vi.fn();

vi.mock('../../services/api', () => ({
  default: {
    post: vi.fn(),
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

function renderResetPassword(initialUrl: string) {
  return render(
    <MemoryRouter initialEntries={[initialUrl]}>
      <Routes>
        <Route path="/reset-password" element={<ResetPassword />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ResetPassword Page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deve redirecionar para /login quando o token não está presente na URL', async () => {
    renderResetPassword('/reset-password');

    await waitFor(() => {
      expect(toast.error).toHaveBeenCalledWith('Token de redefinição não encontrado.');
      expect(mockNavigate).toHaveBeenCalledWith('/login');
    });
  });

  it('deve validar quando as senhas informadas não coincidem', async () => {
    const user = userEvent.setup();
    renderResetPassword('/reset-password?token=token-valido-123');

    await user.type(screen.getByLabelText('Nova Senha'), 'NovaSenha123');
    await user.type(screen.getByLabelText('Confirmar Nova Senha'), 'OutraSenha123');
    await user.click(screen.getByRole('button', { name: /redefinir senha/i }));

    expect(toast.error).toHaveBeenCalledWith('As senhas não coincidem.');
    expect(api.post).not.toHaveBeenCalled();
  });

  it('deve enviar POST /auth/reset-password e exibir confirmação de sucesso', async () => {
    vi.mocked(api.post).mockResolvedValueOnce({ data: { message: 'ok' } });

    const user = userEvent.setup();
    renderResetPassword('/reset-password?token=token-valido-123');

    await user.type(screen.getByLabelText('Nova Senha'), 'NovaSenha123!');
    await user.type(screen.getByLabelText('Confirmar Nova Senha'), 'NovaSenha123!');
    await user.click(screen.getByRole('button', { name: /redefinir senha/i }));

    await waitFor(() => {
      expect(api.post).toHaveBeenCalledWith(
        expect.stringContaining('/auth/reset-password'),
        { token: 'token-valido-123', password: 'NovaSenha123!' },
      );
      expect(screen.getByText('Senha Redefinida!')).toBeInTheDocument();
    });
  });
});
