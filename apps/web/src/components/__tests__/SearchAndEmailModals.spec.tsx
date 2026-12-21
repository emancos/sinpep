import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Cid10Autocomplete } from '../Cid10Autocomplete';
import { CnesSearchModal } from '../CnesSearchModal';
import { SendEmailModal } from '../SendEmailModal';
import api from '../../services/api';
import { getEstabelecimentos } from '../../services/cnes';
import { useEmailRecipients, useSendRequestEmail } from '../../hooks/useRequests';
import { useAuthStore } from '../../store/useAuthStore';
import { toast } from 'sonner';

vi.mock('../../services/api', () => ({
  default: {
    get: vi.fn(),
  },
}));

vi.mock('../../services/cnes', () => ({
  getEstabelecimentos: vi.fn(),
}));

vi.mock('../../hooks/useRequests', () => ({
  useEmailRecipients: vi.fn(),
  useSendRequestEmail: vi.fn(),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe('Search and Email Modals', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAuthStore.setState({
      user: {
        id: 'u1',
        name: 'Maria Reguladora',
        email: 'maria@sinpep.local',
        phone: '(83) 99999-0000',
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('Cid10Autocomplete', () => {
    it('renders selected value and allows clearing it', () => {
      const onChange = vi.fn();
      render(
        <Cid10Autocomplete
          label="CID-10 Principal"
          value={{ id: '1', code: 'I10', description: 'Hipertensão essencial' }}
          onChange={onChange}
          required
        />,
      );

      expect(screen.getByText('I10')).toBeInTheDocument();
      expect(screen.getByText('Hipertensão essencial')).toBeInTheDocument();

      fireEvent.click(screen.getByText('Alterar'));
      expect(onChange).toHaveBeenCalledWith(null);
    });

    it('debounces search, selects result, handles empty results and clear button', async () => {
      vi.useFakeTimers();
      const onChange = vi.fn();
      vi.mocked(api.get).mockResolvedValueOnce({
        data: [
          { id: 'c1', code: 'I10', description: 'Hipertensão essencial' },
          { id: 'c2', code: 'I11', description: 'Doença cardíaca hipertensiva' },
        ],
      });

      render(<Cid10Autocomplete label="CID-10" value={null} onChange={onChange} />);

      const input = screen.getByLabelText('CID-10');

      // Short term (< 2 chars) does not trigger API
      fireEvent.change(input, { target: { value: 'I' } });
      await act(async () => {
        vi.advanceTimersByTime(350);
      });
      expect(api.get).not.toHaveBeenCalled();

      // Valid term triggers API
      fireEvent.change(input, { target: { value: 'I1' } });
      await act(async () => {
        vi.advanceTimersByTime(350);
        await Promise.resolve();
      });

      expect(api.get).toHaveBeenCalledWith('/cid10/search', { params: { q: 'I1' } });
      expect(screen.getByText('2 resultado(s) encontrado(s)')).toBeInTheDocument();

      // Select first item
      fireEvent.click(screen.getByText('Hipertensão essencial'));
      expect(onChange).toHaveBeenCalledWith({
        id: 'c1',
        code: 'I10',
        description: 'Hipertensão essencial',
      });

      // Empty result state
      vi.mocked(api.get).mockResolvedValueOnce({ data: [] });
      fireEvent.change(input, { target: { value: 'ZZ99' } });
      await act(async () => {
        vi.advanceTimersByTime(350);
        await Promise.resolve();
      });
      expect(screen.getByText(/Nenhum CID-10 encontrado para/)).toBeInTheDocument();

      // Clear button resets input
      fireEvent.click(screen.getByTitle('Limpar busca'));
      expect(input).toHaveValue('');
    });

    it('handles API errors gracefully without crashing', async () => {
      vi.useFakeTimers();
      vi.mocked(api.get).mockRejectedValueOnce(new Error('Network error'));

      render(<Cid10Autocomplete label="CID-10" value={null} onChange={vi.fn()} />);
      const input = screen.getByLabelText('CID-10');
      fireEvent.change(input, { target: { value: 'M17' } });

      await act(async () => {
        vi.advanceTimersByTime(350);
        await Promise.resolve();
      });

      expect(screen.getByText(/Nenhum CID-10 encontrado/)).toBeInTheDocument();
    });
  });

  describe('CnesSearchModal', () => {
    it('returns null when closed', () => {
      const { container } = render(
        <CnesSearchModal isOpen={false} onClose={vi.fn()} onSelect={vi.fn()} />,
      );
      expect(container.firstChild).toBeNull();
    });

    it('validates minimum length, searches by name and CNES, paginates, and selects establishment', async () => {
      const onClose = vi.fn();
      const onSelect = vi.fn();

      render(<CnesSearchModal isOpen={true} onClose={onClose} onSelect={onSelect} />);

      const input = screen.getByPlaceholderText(/POLICLINICA/i);
      const submitBtn = screen.getByRole('button', { name: /Buscar/i });

      // Too short
      fireEvent.change(input, { target: { value: 'ab' } });
      fireEvent.click(submitBtn);
      expect(toast.error).toHaveBeenCalledWith('Digite pelo menos 3 caracteres para buscar.');
      expect(getEstabelecimentos).not.toHaveBeenCalled();

      // Search by name with pagination
      vi.mocked(getEstabelecimentos).mockResolvedValueOnce({
        data: [
          {
            coCnes: '2345678',
            noFantasia: 'POLICLINICA CENTRAL',
            noRazaoSocial: 'POLICLINICA CENTRAL LTDA',
            noMunicipio: 'SAO BENTO',
            sgUf: 'PB',
          },
        ],
        page: 1,
        pages: 2,
      } as any);

      fireEvent.change(input, { target: { value: 'POLICLINICA' } });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(getEstabelecimentos).toHaveBeenCalledWith({
          nome: 'POLICLINICA',
          cnes: undefined,
          page: 1,
          limit: 10,
        });
        expect(screen.getByText('POLICLINICA CENTRAL')).toBeInTheDocument();
      });

      // Load more page 2
      vi.mocked(getEstabelecimentos).mockResolvedValueOnce({
        data: [
          {
            coCnes: '9876543',
            noFantasia: '',
            noRazaoSocial: 'HOSPITAL MUNICIPAL',
            noMunicipio: 'SAO BENTO',
            sgUf: 'PB',
          },
        ],
        page: 2,
        pages: 2,
      } as any);

      fireEvent.click(screen.getByText('Carregar mais resultados'));
      await waitFor(() => {
        expect(screen.getByText('HOSPITAL MUNICIPAL')).toBeInTheDocument();
      });

      // Selecting an establishment triggers onSelect & onClose
      fireEvent.click(screen.getByText('HOSPITAL MUNICIPAL'));
      expect(onSelect).toHaveBeenCalledWith(
        expect.objectContaining({ coCnes: '9876543', noRazaoSocial: 'HOSPITAL MUNICIPAL' }),
      );
      expect(onClose).toHaveBeenCalled();
    });

    it('searches by numeric CNES and shows error toasts on empty or failed requests', async () => {
      render(<CnesSearchModal isOpen={true} onClose={vi.fn()} onSelect={vi.fn()} />);

      const input = screen.getByPlaceholderText(/POLICLINICA/i);
      const submitBtn = screen.getByRole('button', { name: /Buscar/i });

      vi.mocked(getEstabelecimentos).mockResolvedValueOnce({ data: [], page: 1, pages: 1 } as any);
      fireEvent.change(input, { target: { value: '1234567' } });
      fireEvent.click(submitBtn);

      await waitFor(() => {
        expect(getEstabelecimentos).toHaveBeenCalledWith({
          nome: undefined,
          cnes: '1234567',
          page: 1,
          limit: 10,
        });
        expect(toast.error).toHaveBeenCalledWith('Nenhum estabelecimento encontrado.');
      });

      vi.mocked(getEstabelecimentos).mockRejectedValueOnce(new Error('API down'));
      fireEvent.click(submitBtn);
      await waitFor(() => {
        expect(toast.error).toHaveBeenCalledWith('Erro ao buscar estabelecimentos no CNES.');
      });
    });
  });

  describe('SendEmailModal', () => {
    const sampleRequest = {
      id: 'req-10',
      code: 42,
      patient: {
        name: 'José Santos',
        phones: [{ phoneNumber: '(83) 98888-1111' }],
      },
      procedures: [{ procedure: { name: 'Tomografia de Crânio' } }],
      attachments: [
        { id: 'att-1', name: 'requisicao.pdf' },
        { id: 'att-2', name: 'laudo.jpg' },
      ],
    };

    it('returns null when closed or request is missing', () => {
      vi.mocked(useEmailRecipients).mockReturnValue({ data: [], isLoading: false } as any);
      vi.mocked(useSendRequestEmail).mockReturnValue({ mutate: vi.fn(), isPending: false } as any);

      const { container } = render(
        <SendEmailModal isOpen={false} onClose={vi.fn()} request={sampleRequest} />,
      );
      expect(container.firstChild).toBeNull();
    });

    it('pre-populates subject, body, attachments, and sends email with success and error handling', () => {
      const mutate = vi.fn();
      const onClose = vi.fn();

      vi.mocked(useEmailRecipients).mockReturnValue({
        data: [
          { id: 'rec-1', name: 'Hospital Regional', email: 'reg@hospital.gov.br' },
        ],
        isLoading: false,
      } as any);
      vi.mocked(useSendRequestEmail).mockReturnValue({ mutate, isPending: false } as any);

      render(<SendEmailModal isOpen={true} onClose={onClose} request={sampleRequest} />);

      expect(screen.getByText('Enviar Solicitação por E-mail')).toBeInTheDocument();
      expect(screen.getByText('requisicao.pdf')).toBeInTheDocument();
      expect(screen.getByText('laudo.jpg')).toBeInTheDocument();

      const subjectInput = screen.getByDisplayValue(
        '[REGULASB-#00042] TOMOGRAFIA DE CRÂNIO - JOSÉ SANTOS',
      );
      expect(subjectInput).toBeInTheDocument();

      const sendBtn = screen.getByRole('button', { name: /Enviar E-mail/i });
      expect(sendBtn).toBeDisabled();

      const emailInput = screen.getByPlaceholderText(/Digite ou selecione um e-mail/i);
      fireEvent.change(emailInput, { target: { value: '  reg@hospital.gov.br  ' } });
      expect(sendBtn).not.toBeDisabled();

      fireEvent.click(sendBtn);
      expect(mutate).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'req-10',
          recipientEmail: 'reg@hospital.gov.br',
          subject: '[REGULASB-#00042] TOMOGRAFIA DE CRÂNIO - JOSÉ SANTOS',
        }),
        expect.objectContaining({
          onSuccess: expect.any(Function),
          onError: expect.any(Function),
        }),
      );

      // Trigger onSuccess callback
      const callbacks = mutate.mock.calls[0][1];
      callbacks.onSuccess({ message: 'Disparado com sucesso!' });
      expect(toast.success).toHaveBeenCalledWith('Disparado com sucesso!');
      expect(onClose).toHaveBeenCalled();

      // Trigger onError callback
      callbacks.onError({ response: { data: { message: 'Falha SMTP' } } });
      expect(toast.error).toHaveBeenCalledWith('Falha SMTP');
    });

    it('renders empty attachments text and pending spinner state', () => {
      vi.mocked(useEmailRecipients).mockReturnValue({ data: [], isLoading: true } as any);
      vi.mocked(useSendRequestEmail).mockReturnValue({ mutate: vi.fn(), isPending: true } as any);

      render(
        <SendEmailModal
          isOpen={true}
          onClose={vi.fn()}
          request={{ id: 'req-11', code: 7, patient: { name: 'Ana' }, attachments: [] }}
        />,
      );

      expect(screen.getByText(/Nenhum anexo no RegulaSB/)).toBeInTheDocument();
      expect(screen.getByText('Enviando...')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Carregando contatos salvos...')).toBeInTheDocument();
    });
  });
});
