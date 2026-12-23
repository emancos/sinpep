import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EnqueuePriorityModal } from '../EnqueuePriorityModal';

describe('EnqueuePriorityModal', () => {
  it('exige chave de autorização e-SUS de 6 caracteres alfanuméricos maiúsculos e prioridade', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <EnqueuePriorityModal
        patient={{
          pacienteNome: 'MARIA ESUS',
          pacienteNuCpf: '111.222.333-44',
          hrMarcacao: '08:30',
          source: 'ESUS',
        }}
        specialty="CONSULTA EM CARDIOLOGIA"
        onClose={vi.fn()}
        onConfirm={onConfirm}
        isPending={false}
      />,
    );

    const submitBtn = screen.getByRole('button', { name: /Confirmar e Adicionar à Fila/i });
    expect(submitBtn).toBeDisabled();

    // Seleciona prioridade, mas sem chave ainda fica bloqueado
    await user.click(screen.getByRole('button', { name: /Paciente Convencional/i }));
    expect(submitBtn).toBeDisabled();

    // Digita chave com menos de 6 caracteres (e minúsculas / símbolos) -> normaliza mas ainda bloqueia
    const keyInput = screen.getByLabelText(/Chave de Autorização \(e-SUS Regulação\)/i);
    await user.type(keyInput, '2km-6r');
    expect(keyInput).toHaveValue('2KM6R');
    expect(submitBtn).toBeDisabled();

    // Completa o 6º caractere (2KM6RS)
    await user.type(keyInput, 's');
    expect(keyInput).toHaveValue('2KM6RS');
    expect(submitBtn).toBeEnabled();

    await user.click(submitBtn);
    expect(onConfirm).toHaveBeenCalledWith('CONVENCIONAL', '2KM6RS');
  });

  it('exige chave de confirmação SINPeP válida e detecta divergência em relação ao atendimento', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <EnqueuePriorityModal
        patient={{
          pacienteNome: 'JOÃO SINPEP',
          pacienteNuCpf: '222.333.444-55',
          hrMarcacao: '09:00',
          source: 'SINPEP',
          confirmationToken: 'SB-8K2A-94YT',
        }}
        specialty="CONSULTA EM DERMATOLOGIA"
        onClose={vi.fn()}
        onConfirm={onConfirm}
        isPending={false}
      />,
    );

    const submitBtn = screen.getByRole('button', { name: /Confirmar e Adicionar à Fila/i });
    await user.click(screen.getByRole('button', { name: /Paciente Prioritário/i }));

    const keyInput = screen.getByLabelText(/Chave de Confirmação \(SINPeP\)/i);
    // Digita chave diferente da esperada -> exibe aviso e mantém desabilitado
    await user.type(keyInput, '8k2a0000');
    expect(keyInput).toHaveValue('SB-8K2A-0000');
    expect(screen.getByText(/não corresponde a este atendimento/i)).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();

    // Corrige para a chave exata do atendimento
    await user.clear(keyInput);
    await user.type(keyInput, '8k2a94yt');
    expect(keyInput).toHaveValue('SB-8K2A-94YT');
    expect(submitBtn).toBeEnabled();

    await user.click(submitBtn);
    expect(onConfirm).toHaveBeenCalledWith('PRIORITARIO', 'SB-8K2A-94YT');
  });
});
