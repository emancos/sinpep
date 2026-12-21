import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MunicipalitiesPage } from '../Municipalities/index';
import { AuxiliaryTables } from '../AuxiliaryTables/index';
import { renderWithProviders, setTestAuth } from '../../test/test-utils';

const mockConfirm = vi.fn();
vi.mock('../../contexts/ConfirmContext', () => ({
  useConfirm: () => mockConfirm,
}));

const mockToast = {
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
};
vi.mock('sonner', () => ({
  toast: {
    success: (...args: any[]) => mockToast.success(...args),
    error: (...args: any[]) => mockToast.error(...args),
    warning: (...args: any[]) => mockToast.warning(...args),
  },
}));

// Municipalities hooks mocks
const mockUseMunicipalities = vi.fn();
const mockCreateMunicipality = vi.fn();
const mockUpdateMunicipality = vi.fn();
const mockDeleteMunicipality = vi.fn();
const mockUploadCoatOfArms = vi.fn();

vi.mock('../../hooks/useMunicipalitiesAdmin', () => ({
  useMunicipalities: (...args: any[]) => mockUseMunicipalities(...args),
  useCreateMunicipality: () => ({ mutateAsync: mockCreateMunicipality, isPending: false }),
  useUpdateMunicipality: () => ({ mutateAsync: mockUpdateMunicipality, isPending: false }),
  useDeleteMunicipality: () => ({ mutateAsync: mockDeleteMunicipality, isPending: false }),
  useUploadCoatOfArms: () => ({ mutateAsync: mockUploadCoatOfArms, isPending: false }),
}));

// AuxiliaryTables hooks mocks
const mockUseSpecialties = vi.fn();
const mockCreateSpecialtyMutate = vi.fn();
const mockUpdateSpecialtyMutate = vi.fn();
const mockDeleteSpecialtyMutate = vi.fn();
const mockToggleSpecialtyMutate = vi.fn();

vi.mock('../../hooks/useSpecialties', () => ({
  useSpecialties: (...args: any[]) => mockUseSpecialties(...args),
  useCreateSpecialty: () => ({ mutate: mockCreateSpecialtyMutate, isPending: false }),
  useUpdateSpecialty: () => ({ mutate: mockUpdateSpecialtyMutate, isPending: false }),
  useDeleteSpecialty: () => ({ mutate: mockDeleteSpecialtyMutate, isPending: false }),
  useToggleSpecialtyActive: () => ({ mutate: mockToggleSpecialtyMutate, isPending: false }),
}));

const mockUseProcedureGroups = vi.fn();
const mockCreateGroupMutate = vi.fn();
const mockUpdateGroupMutate = vi.fn();
const mockDeleteGroupMutate = vi.fn();
const mockToggleGroupMutate = vi.fn();

vi.mock('../../hooks/useProcedures', () => ({
  useProcedureGroups: (...args: any[]) => mockUseProcedureGroups(...args),
  useCreateProcedureGroup: () => ({ mutate: mockCreateGroupMutate, isPending: false }),
  useUpdateProcedureGroup: () => ({ mutate: mockUpdateGroupMutate, isPending: false }),
  useDeleteProcedureGroup: () => ({ mutate: mockDeleteGroupMutate, isPending: false }),
  useToggleProcedureGroupActive: () => ({ mutate: mockToggleGroupMutate, isPending: false }),
}));

const sampleMunicipalities = [
  {
    id: 'mun-1',
    name: 'Palmares',
    slug: 'palmares',
    fullName: 'Prefeitura Municipal de Palmares',
    department: 'Secretaria Municipal de Saúde',
    networkName: 'Rede Municipal',
    systemTitle: 'SINPeP Palmares',
    systemSubtitle: 'Prontuário Eletrônico',
    description: 'Rede integrada',
    badgeText: 'Gestão Clínica',
    coatOfArmsUrl: '/uploads/brasao-palmares.png',
    primaryGradientStart: '#003366',
    primaryGradientEnd: '#001c3a',
    footerText: 'Uso Institucional',
    supportContact: 'suporte@palmares.gov.br',
    isDefault: true,
    isActive: true,
  },
  {
    id: 'mun-2',
    name: 'Catende',
    slug: 'catende',
    fullName: 'Prefeitura Municipal de Catende',
    department: 'SMS Catende',
    networkName: '',
    systemTitle: 'SINPeP Catende',
    systemSubtitle: 'Subtítulo Catende',
    description: '',
    badgeText: '',
    coatOfArmsUrl: 'https://cdn.example.com/brasao.png',
    primaryGradientStart: '#112233',
    primaryGradientEnd: '#000011',
    footerText: '',
    supportContact: '',
    isDefault: false,
    isActive: true,
  },
];

describe('MunicipalitiesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access'] });
    mockConfirm.mockResolvedValue(true);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    mockUseMunicipalities.mockReturnValue({
      data: sampleMunicipalities,
      isLoading: false,
      isError: false,
    });
  });

  it('renders loading, error, and empty states', () => {
    mockUseMunicipalities.mockReturnValueOnce({ data: undefined, isLoading: true, isError: false });
    const { rerender } = renderWithProviders(<MunicipalitiesPage />);
    expect(screen.getByText('Carregando municípios...')).toBeInTheDocument();

    mockUseMunicipalities.mockReturnValueOnce({ data: undefined, isLoading: false, isError: true });
    rerender(<MunicipalitiesPage />);
    expect(screen.getByText('Ocorreu um erro ao carregar os municípios.')).toBeInTheDocument();

    mockUseMunicipalities.mockReturnValueOnce({ data: [], isLoading: false, isError: false });
    rerender(<MunicipalitiesPage />);
    expect(screen.getByText('Nenhum município encontrado')).toBeInTheDocument();
  });

  it('renders municipality cards, filters via search, copies link, and handles image fallback', async () => {
    const user = userEvent.setup();
    renderWithProviders(<MunicipalitiesPage />);

    expect(screen.getByText('Palmares')).toBeInTheDocument();
    expect(screen.getByText('Padrão')).toBeInTheDocument();
    expect(screen.getByText('Catende')).toBeInTheDocument();

    // Search updates query parameter
    const searchInput = screen.getByPlaceholderText(/buscar por município/i);
    await user.type(searchInput, 'Palmares');
    expect(mockUseMunicipalities).toHaveBeenLastCalledWith('Palmares');

    // Copy link
    const writeTextSpy = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue(undefined);
    const copyButtons = screen.getAllByRole('button', { name: /copiar/i });
    await user.click(copyButtons[0]);
    expect(writeTextSpy).toHaveBeenCalledWith(expect.stringContaining('/login?m=palmares'));
    expect(mockToast.success).toHaveBeenCalled();

    // Image onError fallback
    const img = screen.getByAltText('Brasão Palmares') as HTMLImageElement;
    fireEvent.error(img);
    expect(img.getAttribute('src')).toBe('/brasao.png');
  });

  it('creates a new municipality and handles create error', async () => {
    const user = userEvent.setup({ delay: null });
    mockCreateMunicipality.mockResolvedValueOnce({ id: 'mun-3' });

    renderWithProviders(<MunicipalitiesPage />);
    await user.click(screen.getByRole('button', { name: /novo município/i }));
    expect(screen.getByText('Cadastrar Novo Município')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Ex: Palmares'), { target: { value: 'Água Preta' } });
    expect(screen.getByPlaceholderText('Ex: palmares')).toHaveValue('agua-preta');

    fireEvent.change(screen.getByPlaceholderText('Ex: Prefeitura Municipal de Palmares'), {
      target: { value: 'Prefeitura de Água Preta' },
    });

    await user.click(screen.getByRole('button', { name: /salvar município/i }));

    await waitFor(() => {
      expect(mockCreateMunicipality).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Água Preta',
          slug: 'agua-preta',
          fullName: 'Prefeitura de Água Preta',
        }),
      );
      expect(mockToast.success).toHaveBeenCalledWith('Município cadastrado com sucesso!');
    });

    // Error flow
    mockCreateMunicipality.mockRejectedValueOnce({ response: { data: { message: 'Slug duplicado' } } });
    await user.click(screen.getByRole('button', { name: /novo município/i }));
    fireEvent.change(screen.getByPlaceholderText('Ex: Palmares'), { target: { value: 'Recife' } });
    fireEvent.change(screen.getByPlaceholderText('Ex: Prefeitura Municipal de Palmares'), {
      target: { value: 'Prefeitura do Recife' },
    });
    await user.click(screen.getByRole('button', { name: /salvar município/i }));

    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Slug duplicado');
    });
  });

  it('edits an existing municipality and deletes a non-default municipality', async () => {
    const user = userEvent.setup();
    mockUpdateMunicipality.mockResolvedValueOnce({});
    mockDeleteMunicipality.mockResolvedValueOnce({});

    renderWithProviders(<MunicipalitiesPage />);

    const editBtns = screen.getAllByTitle('Editar configurações');
    await user.click(editBtns[1]);
    expect(screen.getByText('Editar Configurações do Município')).toBeInTheDocument();

    const nameInput = screen.getByPlaceholderText('Ex: Palmares');
    await user.clear(nameInput);
    await user.type(nameInput, 'Catende Atualizado');
    await user.click(screen.getByRole('button', { name: /salvar município/i }));

    await waitFor(() => {
      expect(mockUpdateMunicipality).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'mun-2',
          data: expect.objectContaining({ name: 'Catende Atualizado' }),
        }),
      );
      expect(mockToast.success).toHaveBeenCalledWith('Configurações do município atualizadas!');
    });

    // Delete non-default municipality
    const deleteBtn = screen.getByTitle('Excluir município');
    await user.click(deleteBtn);

    await waitFor(() => {
      expect(mockConfirm).toHaveBeenCalled();
      expect(mockDeleteMunicipality).toHaveBeenCalledWith('mun-2');
      expect(mockToast.success).toHaveBeenCalledWith('Município removido com sucesso!');
    });
  });

  it('uploads coat of arms image and handles upload error', async () => {
    const user = userEvent.setup();
    mockUploadCoatOfArms.mockResolvedValueOnce({});

    const { container } = renderWithProviders(<MunicipalitiesPage />);
    const uploadBtns = screen.getAllByTitle('Alterar imagem do brasão');
    await user.click(uploadBtns[0]);

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['png-bytes'], 'brasao.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockUploadCoatOfArms).toHaveBeenCalledWith({ id: 'mun-1', file });
      expect(mockToast.success).toHaveBeenCalledWith('Brasão atualizado com sucesso!');
    });

    // Upload error
    mockUploadCoatOfArms.mockRejectedValueOnce({ response: { data: { message: 'Arquivo inválido' } } });
    await user.click(uploadBtns[0]);
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Arquivo inválido');
    });
  });
});

describe('AuxiliaryTables', () => {
  const sampleSpecialties = [
    { id: 'sp-1', name: 'CARDIOLOGIA', description: 'Coração', isActive: true },
    { id: 'sp-2', name: 'ORTOPEDIA', description: null, isActive: false },
  ];

  const sampleGroups = [
    { id: 'grp-1', name: 'EXAMES LABORATORIAIS', isActive: true },
    { id: 'grp-2', name: 'EXAMES DE IMAGEM', isActive: false },
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access', 'specialties:write', 'procedure-groups:write'] });
    mockConfirm.mockResolvedValue(true);

    mockUseSpecialties.mockReturnValue({
      data: { data: sampleSpecialties, total: 2 },
      isLoading: false,
      isError: false,
    });
    mockUseProcedureGroups.mockReturnValue({
      data: sampleGroups,
      isLoading: false,
      isError: false,
    });
  });

  it('renders loading and error states for specialties tab', () => {
    mockUseSpecialties.mockReturnValueOnce({ data: undefined, isLoading: true, isError: false });
    const { rerender } = renderWithProviders(<AuxiliaryTables />);
    expect(screen.getByText("'Carregando...'")).toBeInTheDocument();

    mockUseSpecialties.mockReturnValueOnce({ data: undefined, isLoading: false, isError: true });
    rerender(<AuxiliaryTables />);
    expect(screen.getByText('Erro ao carregar lista de especialidades.')).toBeInTheDocument();
  });

  it('searches, toggles inactive, creates, edits, toggles active, and deletes specialties', async () => {
    const user = userEvent.setup();
    mockCreateSpecialtyMutate.mockImplementation((_payload, opts) => opts?.onSuccess?.());
    mockUpdateSpecialtyMutate.mockImplementation((_payload, opts) => opts?.onSuccess?.());
    mockToggleSpecialtyMutate.mockImplementation((_id, opts) => opts?.onSuccess?.());
    mockDeleteSpecialtyMutate.mockImplementation((_id, opts) => opts?.onSuccess?.());

    renderWithProviders(<AuxiliaryTables />);

    expect(screen.getByText('CARDIOLOGIA')).toBeInTheDocument();
    expect(screen.getByText('ORTOPEDIA')).toBeInTheDocument();
    expect(screen.getByText('Desabilitada')).toBeInTheDocument();

    // Filter
    const searchInput = screen.getByPlaceholderText('Buscar especialidades...');
    await user.type(searchInput, 'cardio');
    expect(screen.getByText('CARDIOLOGIA')).toBeInTheDocument();
    expect(screen.queryByText('ORTOPEDIA')).not.toBeInTheDocument();
    await user.clear(searchInput);

    // Toggle showInactive
    const inactiveToggle = screen.getByLabelText('Mostrar desabilitadas');
    await user.click(inactiveToggle);
    expect(mockUseSpecialties).toHaveBeenLastCalledWith(true);

    // Create specialty
    await user.click(screen.getByRole('button', { name: /nova especialidade/i }));
    await user.type(screen.getByPlaceholderText('Ex: Cardiologia'), 'Neurologia');
    await user.type(screen.getByPlaceholderText(/descrição ou observações/i), 'Sistema nervoso');
    await user.click(screen.getByRole('button', { name: /salvar/i }));

    expect(mockCreateSpecialtyMutate).toHaveBeenCalledWith(
      { name: 'NEUROLOGIA', description: 'Sistema nervoso' },
      expect.any(Object),
    );
    expect(mockToast.success).toHaveBeenCalledWith('Especialidade criada com sucesso!');

    // Edit specialty
    const editButtons = screen.getAllByTitle('Editar');
    await user.click(editButtons[0]);
    const nameInput = screen.getByPlaceholderText('Ex: Cardiologia');
    await user.clear(nameInput);
    await user.type(nameInput, 'Cardiologia Pediátrica');
    await user.click(screen.getByRole('button', { name: /salvar/i }));

    expect(mockUpdateSpecialtyMutate).toHaveBeenCalledWith(
      { id: 'sp-1', name: 'CARDIOLOGIA PEDIÁTRICA', description: 'Coração' },
      expect.any(Object),
    );
    expect(mockToast.success).toHaveBeenCalledWith('Especialidade atualizada com sucesso!');

    // Toggle active
    await user.click(screen.getByTitle('Desabilitar'));
    await waitFor(() => {
      expect(mockToggleSpecialtyMutate).toHaveBeenCalledWith('sp-1', expect.any(Object));
      expect(mockToast.success).toHaveBeenCalledWith('Especialidade desabilitada com sucesso!');
    });

    // Delete specialty
    const deleteButtons = screen.getAllByTitle('Excluir Definitivamente');
    await user.click(deleteButtons[0]);
    await waitFor(() => {
      expect(mockDeleteSpecialtyMutate).toHaveBeenCalledWith('sp-1', expect.any(Object));
      expect(mockToast.success).toHaveBeenCalledWith('Especialidade excluída com sucesso!');
    });
  });

  it('switches to procedure groups tab and handles CRUD, toggle, delete, loading and error states', async () => {
    const user = userEvent.setup();
    mockCreateGroupMutate.mockImplementation((_payload, opts) => opts?.onSuccess?.());
    mockUpdateGroupMutate.mockImplementation((_payload, opts) => opts?.onSuccess?.());
    mockToggleGroupMutate.mockImplementation((_id, opts) => opts?.onSuccess?.());
    mockDeleteGroupMutate.mockImplementation((_id, opts) => opts?.onSuccess?.());

    renderWithProviders(<AuxiliaryTables />);
    await user.click(screen.getByRole('button', { name: /grupos de procedimentos/i }));

    expect(screen.getByText('EXAMES LABORATORIAIS')).toBeInTheDocument();
    expect(screen.getByText('EXAMES DE IMAGEM')).toBeInTheDocument();

    // Search groups
    const searchInput = screen.getByPlaceholderText('Buscar grupos de procedimentos...');
    await user.type(searchInput, 'imagem');
    expect(screen.queryByText('EXAMES LABORATORIAIS')).not.toBeInTheDocument();
    expect(screen.getByText('EXAMES DE IMAGEM')).toBeInTheDocument();
    await user.clear(searchInput);

    // Show inactive toggle
    await user.click(screen.getByLabelText('Mostrar desabilitados'));
    expect(mockUseProcedureGroups).toHaveBeenLastCalledWith(true);

    // Create group
    await user.click(screen.getByRole('button', { name: /novo grupo/i }));
    await user.type(screen.getByPlaceholderText('Ex: Cardiologia'), 'Ultrassonografia');
    await user.click(screen.getByRole('button', { name: /salvar/i }));

    expect(mockCreateGroupMutate).toHaveBeenCalledWith(
      { name: 'ULTRASSONOGRAFIA' },
      expect.any(Object),
    );
    expect(mockToast.success).toHaveBeenCalledWith('Grupo de procedimento criado com sucesso!');

    // Edit group
    const editButtons = screen.getAllByTitle('Editar');
    await user.click(editButtons[0]);
    const nameInput = screen.getByPlaceholderText('Ex: Cardiologia');
    await user.clear(nameInput);
    await user.type(nameInput, 'Lab Geral');
    await user.click(screen.getByRole('button', { name: /salvar/i }));

    expect(mockUpdateGroupMutate).toHaveBeenCalledWith(
      { id: 'grp-1', data: { name: 'LAB GERAL' } },
      expect.any(Object),
    );
    expect(mockToast.success).toHaveBeenCalledWith('Grupo de procedimento atualizado com sucesso!');

    // Toggle active group
    await user.click(screen.getByTitle('Desabilitar'));
    await waitFor(() => {
      expect(mockToggleGroupMutate).toHaveBeenCalledWith('grp-1', expect.any(Object));
      expect(mockToast.success).toHaveBeenCalledWith('Grupo desabilitado com sucesso!');
    });

    // Delete group
    const deleteButtons = screen.getAllByTitle('Excluir Definitivamente');
    await user.click(deleteButtons[0]);
    await waitFor(() => {
      expect(mockDeleteGroupMutate).toHaveBeenCalledWith('grp-1', expect.any(Object));
      expect(mockToast.success).toHaveBeenCalledWith('Grupo excluído com sucesso!');
    });
  });
});
