import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ValidateConfirmationTokenModal } from '../ValidateConfirmationTokenModal';

const mockMutateAsync = vi.fn();

vi.mock('../../../hooks/useRegulation', () => ({
  useValidateRegulationToken: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

describe('ValidateConfirmationTokenModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('não deve renderizar nada quando isOpen=false', () => {
    const { container } = render(
      <ValidateConfirmationTokenModal isOpen={false} onClose={vi.fn()} />,
    );
    expect(container.firstChild).toBeNull();
  });

  it('deve auto-formatar a chave no padrão SB-XXXX-YYYY, validar e exibir card de sucesso', async () => {
    const onPatientValidated = vi.fn();
    mockMutateAsync.mockResolvedValueOnce({
      id: 'req-1',
      confirmationToken: 'SB-8K2A-94YT',
      protocolNumber: 'REG-2026-0099',
      scheduledDate: '2026-06-15',
      scheduledTime: '09:30',
      priority: 'PRIORITARIO',
      patient: {
        name: 'Paciente Fictício Beta',
        cpf: '111.222.333-44',
        cns: '700000000000009',
      },
      procedure: {
        name: 'Consulta em Dermatologia',
      },
      requestingHealthCenter: {
        name: 'UBS Norte Fictícia',
      },
    });

    const user = userEvent.setup();
    render(
      <ValidateConfirmationTokenModal
        isOpen={true}
        onClose={vi.fn()}
        onPatientValidated={onPatientValidated}
        executingHealthCenterId="hc-exec-1"
      />,
    );

    const input = screen.getByPlaceholderText('SB-XXXX-YYYY');
    await user.type(input, '8k2a94yt');

    expect(input).toHaveValue('SB-8K2A-94YT');

    await user.click(screen.getByRole('button', { name: /validar atendimento/i }));

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledWith({
        token: 'SB-8K2A-94YT',
        executingHealthCenterId: 'hc-exec-1',
      });
      expect(onPatientValidated).toHaveBeenCalledTimes(1);
      expect(screen.getByText('Chave Confirmada com Sucesso!')).toBeInTheDocument();
      expect(screen.getByText('Paciente Fictício Beta')).toBeInTheDocument();
    });
  });
});
