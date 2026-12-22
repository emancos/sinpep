import { beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import api from '../../../services/api';
import { PreparationEditor } from '../PreparationEditor';
import { ProcedureIntegraSusForm } from '../ProcedureIntegraSusForm';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';
import { toast } from 'sonner';

const mockNavigate = vi.fn();
const mockUseProcedure = vi.fn();
const mockUsePreparation = vi.fn();
const mockSavePreparation = vi.fn();
const mockUseProcedureGroups = vi.fn();
const mockCreateGroupAsync = vi.fn();
const mockCreateProc = vi.fn();
const mockUpdateProc = vi.fn();
const mockSearchIntegraSus = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../../services/api', () => ({
  default: {
    get: vi.fn(),
  },
}));

vi.mock('../../../hooks/useProcedures', () => ({
  useProcedure: (...args: any[]) => mockUseProcedure(...args),
  useProcedurePreparation: (...args: any[]) => mockUsePreparation(...args),
  useSaveProcedurePreparation: () => ({ mutate: mockSavePreparation, isPending: false }),
  useProcedureGroups: (...args: any[]) => mockUseProcedureGroups(...args),
  useCreateProcedureGroup: () => ({ mutateAsync: mockCreateGroupAsync, isPending: false }),
  useCreateProcedure: () => ({ mutate: mockCreateProc, isPending: false }),
  useUpdateProcedure: () => ({ mutate: mockUpdateProc, isPending: false }),
  useSearchIntegraSus: (...args: any[]) => mockSearchIntegraSus(...args),
}));

vi.mock('sonner', () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

describe('PreparationEditor', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
    (document as any).execCommand = vi.fn();
    window.print = vi.fn();
    mockUseProcedure.mockReturnValue({
      data: {
        id: 'proc-1',
        code: '0205020046',
        name: 'USG ABDOME TOTAL',
        procedureGroup: { name: 'ULTRASSONOGRAFIA' },
      },
      isLoading: false,
    });
    mockUsePreparation.mockReturnValue({
      data: null,
      isLoading: false,
    });
  });

  it('renders loading state', () => {
    mockUseProcedure.mockReturnValue({ data: undefined, isLoading: true });
    renderWithProviders(<PreparationEditor procedureIdProp="proc-1" />);
    expect(screen.getByText('Carregando preparo do procedimento...')).toBeInTheDocument();
  });

  it('populates default preparation, formats with toolbar, switches to preview, and saves', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();
    mockSavePreparation.mockImplementation((_p, opts) => opts.onSuccess());

    renderWithProviders(<PreparationEditor procedureIdProp="proc-1" onBackProp={onBack} />);

    expect(screen.getByText('USG ABDOME TOTAL')).toBeInTheDocument();

    // Update fasting hours, companion, medication
    const fastingInput = screen.getByRole('spinbutton');
    await user.clear(fastingInput);
    await user.type(fastingInput, '8');

    await user.click(screen.getByRole('checkbox'));
    await user.type(
      screen.getByPlaceholderText(/Suspender anticoagulantes/i),
      'Suspender AAS 24h antes',
    );

    // Toolbar commands & clinical boxes
    await user.click(screen.getByTitle('Negrito'));
    await user.click(screen.getByTitle('Itálico'));
    await user.click(screen.getByTitle('Sublinhado'));
    await user.click(screen.getByTitle('Tachado'));
    await user.click(screen.getByTitle('Título 1'));
    await user.click(screen.getByTitle('Título 2'));
    await user.click(screen.getByTitle('Título 3'));
    await user.click(screen.getByTitle('Parágrafo'));
    await user.click(screen.getByTitle('Lista com Marcadores'));
    await user.click(screen.getByTitle('Lista Numerada'));
    await user.click(screen.getByTitle('Inserir Tabela de Horários'));
    await user.click(screen.getByRole('button', { name: /\+ Jejum/i }));
    await user.click(screen.getByRole('button', { name: /\+ Alerta/i }));
    await user.click(screen.getByRole('button', { name: /\+ Remédios/i }));
    await user.click(screen.getByRole('button', { name: /\+ Hidratação/i }));
    await user.click(screen.getByTitle('Limpar Formatação'));
    expect((document as any).execCommand).toHaveBeenCalled();

    // Print
    await user.click(screen.getByTitle('Imprimir Guia de Preparo'));
    expect(window.print).toHaveBeenCalled();

    // Switch to preview and back
    await user.click(screen.getByRole('button', { name: /Pré-visualização do Paciente/i }));
    expect(screen.getByText('Guia de Preparo e Instruções Clínicas')).toBeInTheDocument();
    expect(screen.getByText('8 horas de jejum total')).toBeInTheDocument();
    expect(screen.getByText('Obrigatório acompanhante adulto')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Editor de Instruções/i }));

    // Save
    await user.click(screen.getByRole('button', { name: /Salvar Preparo/i }));
    expect(mockSavePreparation).toHaveBeenCalledWith(
      expect.objectContaining({
        procedureId: 'proc-1',
        data: expect.objectContaining({
          fastingHours: 8,
          requiresCompanion: true,
          medicationInstructions: 'Suspender AAS 24h antes',
        }),
      }),
      expect.any(Object),
    );

    await user.click(screen.getByTitle('Voltar'));
    expect(onBack).toHaveBeenCalled();
  });
});

describe('ProcedureIntegraSusForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
    mockUseProcedure.mockReturnValue({ data: undefined });
    mockUseProcedureGroups.mockReturnValue({
      data: [{ id: 'grp-1', name: 'DIAGNOSTICO', groupCode: '02', isActive: true }],
    });
    mockSearchIntegraSus.mockReturnValue({
      data: [
        {
          co_procedimento: '0205020046',
          no_procedimento: 'ULTRASSONOGRAFIA',
          vl_sa: 37.95,
          tp_sexo: 'F',
          nu_idade_minima: 120,
          nu_idade_maxima: 720,
        },
      ],
      isFetching: false,
    });
  });

  it('validates required fields, imports directly from Integra-SUS, creates inline group, clears and submits', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    const onBack = vi.fn();
    mockCreateProc.mockImplementation((_payload, opts) => opts.onSuccess());
    mockCreateGroupAsync.mockResolvedValue({ id: 'grp-new', name: 'NOVO GRUPO' });
    (api.get as any).mockResolvedValueOnce({
      data: [
        {
          co_procedimento: '0205020046',
          no_procedimento: 'ULTRASSONOGRAFIA DE ABDOME',
          vl_sa: 37.95,
          tp_sexo: 'AMBOS',
          nu_idade_minima: 0,
          nu_idade_maxima: 1200,
        },
      ],
    });

    renderWithProviders(
      <ProcedureIntegraSusForm onSuccessProp={onSuccess} onBackProp={onBack} />,
    );

    // Validation error when empty
    await user.click(screen.getByRole('button', { name: /SALVAR/i }));
    expect(toast.error).toHaveBeenCalledWith('Informe o código interno do procedimento.');

    // Direct code search via axios
    const codeInput = screen.getByPlaceholderText('00.00.00.000-0');
    await user.type(codeInput, '0205020046');
    await user.click(screen.getByTitle(/Buscar na INTEGRA SUS API/i));

    await waitFor(() => {
      expect(screen.getByPlaceholderText('Nome do procedimento')).toHaveValue(
        'ULTRASSONOGRAFIA DE ABDOME',
      );
    });

    // Inline group creation
    await user.click(screen.getByRole('button', { name: /Cadastrar novo grupo/i }));
    await user.type(screen.getByPlaceholderText(/Nome do novo grupo/i), 'Exames Lab');
    await user.click(screen.getByRole('button', { name: 'Adicionar' }));
    await waitFor(() => expect(mockCreateGroupAsync).toHaveBeenCalled());

    // Toggle switches
    const switches = screen.getAllByRole('switch');
    await user.click(switches[0]);
    await user.click(switches[1]);

    // Submit create
    await user.click(screen.getByRole('button', { name: /SALVAR/i }));
    expect(mockCreateProc).toHaveBeenCalled();
    expect(onSuccess).toHaveBeenCalled();

    // Clear and Back
    await user.click(screen.getByRole('button', { name: /LIMPAR/i }));
    await user.click(screen.getByRole('button', { name: /VOLTAR/i }));
    expect(onBack).toHaveBeenCalled();
  });

  it('loads procedure in edit mode and updates it', async () => {
    const user = userEvent.setup();
    const onSuccess = vi.fn();
    mockUseProcedure.mockReturnValue({
      data: {
        id: 'proc-1',
        code: '0205020046',
        name: 'USG EDIT',
        procedureGroupId: 'grp-1',
        sigtapValue: 40.5,
        genderAllowed: 'AMBOS',
      },
    });
    mockUpdateProc.mockImplementation((_args, opts) => opts.onSuccess());

    renderWithProviders(
      <ProcedureIntegraSusForm procedureIdProp="proc-1" onSuccessProp={onSuccess} />,
    );

    expect(await screen.findByDisplayValue('USG EDIT')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /SALVAR/i }));
    expect(mockUpdateProc).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'proc-1' }),
      expect.any(Object),
    );
    expect(onSuccess).toHaveBeenCalled();
  });
});
