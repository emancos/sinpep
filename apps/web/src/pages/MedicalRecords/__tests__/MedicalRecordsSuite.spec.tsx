import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import api from '../../../services/api';
import { MedicalRecords } from '../index';
import { MedicalHistory } from '../History';
import { AttachmentViewer } from '../AttachmentViewer';
import { Cid10Select } from '../Cid10Select';
import { MedicationSelect } from '../MedicationSelect';
import { ClinicalHistoryDrawer } from '../ClinicalHistoryDrawer';
import { ExportRecordModal } from '../ExportRecordModal';
import { StickyClinicalHeader } from '../StickyClinicalHeader';
import { Step1Anamnesis, type RecordAnamnesisState } from '../create-record/Step1Anamnesis';
import { Step3Review } from '../create-record/Step3Review';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';

const mockNavigate = vi.fn();
vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const mockToast = {
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
  info: vi.fn(),
};
vi.mock('sonner', () => ({
  toast: {
    success: (...args: any[]) => mockToast.success(...args),
    error: (...args: any[]) => mockToast.error(...args),
    warning: (...args: any[]) => mockToast.warning(...args),
    info: (...args: any[]) => mockToast.info(...args),
  },
}));

vi.mock('../../../services/api', () => ({
  apiUrl: 'http://localhost:3000',
  default: {
    get: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

const mockUsePatients = vi.fn();
vi.mock('../../../hooks/usePatients', () => ({
  usePatients: (...args: any[]) => mockUsePatients(...args),
}));

const mockUseMedicalRecords = vi.fn();
vi.mock('../../../hooks/useMedicalRecords', () => ({
  useMedicalRecords: (...args: any[]) => mockUseMedicalRecords(...args),
}));

const mockUseSecureBlobUrl = vi.fn();
vi.mock('../../../hooks/useSecureBlobUrl', () => ({
  useSecureBlobUrl: (...args: any[]) => mockUseSecureBlobUrl(...args),
}));

vi.mock('@react-pdf/renderer', () => ({
  PDFDownloadLink: ({ children, fileName }: any) => (
    <a data-testid="pdf-download-link" download={fileName} href="#pdf">
      {typeof children === 'function' ? children({ loading: false }) : children}
    </a>
  ),
  Document: ({ children }: any) => <div>{children}</div>,
  Page: ({ children }: any) => <div>{children}</div>,
  Text: ({ children }: any) => <span>{children}</span>,
  View: ({ children }: any) => <div>{children}</div>,
  StyleSheet: { create: (s: any) => s },
}));

vi.mock('../MedicalRecordPDF', () => ({
  MedicalRecordPDF: () => <div data-testid="mock-pdf" />,
}));

vi.mock('react-zoom-pan-pinch', () => ({
  TransformWrapper: ({ children }: any) =>
    children({ zoomIn: vi.fn(), zoomOut: vi.fn(), resetTransform: vi.fn() }),
  TransformComponent: ({ children }: any) => <div>{children}</div>,
}));

vi.mock('../../../components/AuthThumbnail', () => ({
  AuthThumbnail: ({ name }: any) => <span data-testid="auth-thumb">{name}</span>,
}));

vi.mock('../../../components/PrescriptionPrintModal', () => ({
  PrescriptionPrintModal: ({ isOpen, onClose }: any) =>
    isOpen ? <div data-testid="prescription-modal"><button onClick={onClose}>Fechar Receita</button></div> : null,
}));
vi.mock('../../../components/MedicalCertificateModal', () => ({
  MedicalCertificateModal: ({ isOpen, initialDocType, onClose }: any) =>
    isOpen ? <div data-testid={`certificate-modal-${initialDocType}`}><button onClick={onClose}>Fechar Atestado</button></div> : null,
}));
vi.mock('../../../components/MedicalReportModal', () => ({
  MedicalReportModal: ({ isOpen, onClose }: any) =>
    isOpen ? <div data-testid="report-modal"><button onClick={onClose}>Fechar Laudo</button></div> : null,
}));
vi.mock('../../../components/ApacReportModal', () => ({
  ApacReportModal: ({ isOpen, onClose }: any) =>
    isOpen ? <div data-testid="apac-modal"><button onClick={onClose}>Fechar APAC</button></div> : null,
}));

const sampleRecords = [
  {
    id: 'rec-1',
    recordDate: '2026-04-10T10:30:00Z',
    observation: 'Paciente apresenta melhora clínica significativa.',
    cid10: 'I10',
    cid10Secondary: 'E11',
    cid10AssociatedCauses: 'Z00',
    isActive: true,
    executingUnitName: 'UBS Central',
    executingUnitCnes: '2606712',
    doctor: {
      name: 'Carlos Mendes',
      doctors: [
        {
          crm: '12345',
          crmState: 'PE',
          doctorSpecialties: [{ specialty: { name: 'CARDIOLOGIA' } }],
        },
      ],
    },
    medications: [{ name: 'Losartana 50mg', dosage: '1 cp/dia' }],
    medicationsJustification: 'Controle pressórico',
    requestedExams: ['0202010295 - GLICOSE'],
    examsJustification: 'Acompanhamento metabólico',
    attachments: [
      { id: 'att-1', fileName: 'exame.png', fileType: 'image/png', fileUrl: '/api/storage/exame.png' },
    ],
    returnRequestedValue: '30',
    returnRequestedUnit: 'DIAS',
    returnPriority: 'PRIORITARIO',
  },
];

describe('MedicalRecords (index.tsx)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
  });

  it('renders loading, error, empty, and patient list with navigation', async () => {
    const user = userEvent.setup();
    mockUsePatients.mockReturnValueOnce({ data: undefined, isLoading: true, isError: false });
    const { rerender } = renderWithProviders(<MedicalRecords />);
    expect(document.querySelector('.animate-spin')).toBeInTheDocument();

    mockUsePatients.mockReturnValueOnce({ data: undefined, isLoading: false, isError: true });
    rerender(<MedicalRecords />);
    expect(screen.getByText('Erro ao carregar lista de pacientes.')).toBeInTheDocument();

    mockUsePatients.mockReturnValueOnce({ data: { data: [], total: 0 }, isLoading: false, isError: false });
    rerender(<MedicalRecords />);
    expect(screen.getByText('Nenhum paciente encontrado.')).toBeInTheDocument();

    mockUsePatients.mockReturnValue({
      data: {
        data: [{ id: 'pat-1', name: 'José Santos', cpf: '123.456.789-00', birthDate: '1980-05-10' }],
        total: 1,
      },
      isLoading: false,
      isError: false,
    });
    rerender(<MedicalRecords />);
    expect(screen.getByText('José Santos')).toBeInTheDocument();

    await user.click(screen.getByText('José Santos'));
    expect(mockNavigate).toHaveBeenCalledWith('/medical-records/pat-1');

    await user.type(screen.getByPlaceholderText(/buscar por nome/i), 'José');
    await waitFor(() => {
      expect(mockUsePatients).toHaveBeenLastCalledWith(expect.objectContaining({ search: 'José' }));
    });
  });
});

describe('MedicalHistory (History.tsx)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access', 'medical-records:write'] });
    (api.get as any).mockResolvedValue({
      data: {
        id: 'pat-1',
        name: 'Maria Clara',
        cpf: '111.222.333-44',
        cns: '700000000000001',
        attentionLevel: 'ALTO',
      },
    });
    (api.patch as any).mockResolvedValue({});
    (api.delete as any).mockResolvedValue({});
    mockUseMedicalRecords.mockReturnValue({ data: { data: sampleRecords }, isLoading: false });
    mockUseSecureBlobUrl.mockReturnValue({ blobUrl: 'blob:http://localhost/img', isLoading: false, error: null });
  });

  const renderHistory = () =>
    renderWithProviders(
      <Routes>
        <Route path="/medical-records/:id" element={<MedicalHistory />} />
      </Routes>,
      { routerProps: { initialEntries: ['/medical-records/pat-1'] } },
    );

  it('renders patient header, timeline, expands record, opens document/export/attachment modals, and handles admin actions', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    renderHistory();

    await waitFor(() => {
      expect(screen.getByText('Maria Clara')).toBeInTheDocument();
    });

    expect(screen.getByText(/Atendimento por Dr\(a\)\. Carlos Mendes/)).toBeInTheDocument();
    expect(screen.getByText('CID: I10')).toBeInTheDocument();

    // Filter by CID
    const search = screen.getByPlaceholderText(/buscar por médico/i);
    await user.type(search, 'Z99');
    expect(screen.getByText('Nenhum atendimento encontrado.')).toBeInTheDocument();
    await user.clear(search);

    // Expand record
    await user.click(screen.getByText(/Atendimento por Dr\(a\)\. Carlos Mendes/));
    expect(screen.getByText('Prescrição e Observações')).toBeInTheDocument();
    expect(screen.getByText('Losartana 50mg')).toBeInTheDocument();
    expect(screen.getByText('0202010295 - GLICOSE')).toBeInTheDocument();
    expect(screen.getByText(/Retorno Solicitado: 30 dias/i)).toBeInTheDocument();

    // Click attachment to open viewer
    await user.click(screen.getByTestId('auth-thumb'));
    expect(screen.getByAltText('exame.png')).toBeInTheDocument();

    // Admin toggle status and delete
    await user.click(screen.getByRole('button', { name: 'Desabilitar Atendimento' }));
    await waitFor(() => {
      expect(api.patch).toHaveBeenCalled();
      expect(mockToast.success).toHaveBeenCalledWith('Status do atendimento atualizado!');
    });

    await user.click(screen.getByRole('button', { name: 'Deletar Atendimento' }));
    await waitFor(() => {
      expect(api.delete).toHaveBeenCalled();
      expect(mockToast.success).toHaveBeenCalledWith('Atendimento excluído com sucesso!');
    });

    // Open export PDF modal
    await user.click(screen.getByRole('button', { name: /exportar pdf/i }));
    expect(screen.getByText('Exportar Prontuário em PDF')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));

    // Open document dropdown modals
    await user.click(screen.getByRole('button', { name: /emitir documentos/i }));
    await user.click(screen.getByText(/receita/i));
    expect(screen.getByTestId('prescription-modal')).toBeInTheDocument();
    await user.click(screen.getByText('Fechar Receita'));

    await user.click(screen.getByRole('button', { name: /emitir documentos/i }));
    await user.click(screen.getByText(/atestado médico/i));
    expect(screen.getByTestId('certificate-modal-atestado')).toBeInTheDocument();
    await user.click(screen.getByText('Fechar Atestado'));

    await user.click(screen.getByRole('button', { name: /emitir documentos/i }));
    await user.click(screen.getByText(/declaração de comparecimento/i));
    expect(screen.getByTestId('certificate-modal-declaracao')).toBeInTheDocument();
    await user.click(screen.getByText('Fechar Atestado'));

    await user.click(screen.getByRole('button', { name: /emitir documentos/i }));
    await user.click(screen.getByText(/relatório médico/i));
    expect(screen.getByTestId('report-modal')).toBeInTheDocument();
    await user.click(screen.getByText('Fechar Laudo'));

    await user.click(screen.getByRole('button', { name: /emitir documentos/i }));
    await user.click(screen.getByText(/apac/i));
    expect(screen.getByTestId('apac-modal')).toBeInTheDocument();
    await user.click(screen.getByText('Fechar APAC'));

    // Navigate to new record
    await user.click(screen.getByRole('button', { name: /novo atendimento/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/medical-records/pat-1/new');
  });
});

describe('AttachmentViewer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders loading, error, image zoom controls, and pdf iframe states', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    mockUseSecureBlobUrl.mockReturnValueOnce({ blobUrl: null, isLoading: true, error: null });
    const { rerender } = renderWithProviders(
      <AttachmentViewer file={{ url: '/f.png', type: 'image/png', name: 'foto.png' }} onClose={onClose} />,
    );
    expect(screen.getByText('Carregando anexo de forma segura...')).toBeInTheDocument();

    mockUseSecureBlobUrl.mockReturnValueOnce({ blobUrl: null, isLoading: false, error: new Error('fail') });
    rerender(<AttachmentViewer file={{ url: '/f.png', type: 'image/png', name: 'foto.png' }} onClose={onClose} />);
    expect(screen.getByText('Não foi possível carregar o anexo')).toBeInTheDocument();

    mockUseSecureBlobUrl.mockReturnValueOnce({ blobUrl: 'blob:img', isLoading: false, error: null });
    rerender(<AttachmentViewer file={{ url: '/f.png', type: 'image/png', name: 'foto.png' }} onClose={onClose} />);
    expect(screen.getByAltText('foto.png')).toBeInTheDocument();
    await user.click(screen.getByTitle('Aumentar Zoom (+)'));
    await user.click(screen.getByTitle('Diminuir Zoom (-)'));
    await user.click(screen.getByTitle('Ajustar ao centro / Redefinir'));

    mockUseSecureBlobUrl.mockReturnValueOnce({ blobUrl: 'blob:pdf', isLoading: false, error: null });
    rerender(<AttachmentViewer file={{ url: '/doc.pdf', type: 'application/pdf', name: 'laudo.pdf' }} onClose={onClose} />);
    expect(screen.getByTitle('laudo.pdf')).toBeInTheDocument();
  });
});

describe('Cid10Select', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
    (api.get as any).mockResolvedValue({
      data: [{ id: '1', code: 'M51.1', description: 'Transtornos de discos lombares' }],
    });
  });

  it('opens modal, searches and selects a CID-10 code', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    renderWithProviders(<Cid10Select label="CID Principal" value="" onChange={onChange} required />);

    const searchBtn = screen.getByRole('button');
    await user.click(searchBtn);

    expect(screen.getByText('Pesquisar CID-10')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('M51.1')).toBeInTheDocument();
    });

    await user.click(screen.getByText('M51.1'));
    expect(onChange).toHaveBeenCalledWith('M51.1');

    // Clear input triggers onChange('')
    const inlineInput = screen.getByPlaceholderText(/digite o código exato/i);
    await user.clear(inlineInput);
    expect(onChange).toHaveBeenCalledWith('');

    // Exact code autocomplete
    fireEvent.change(inlineInput, { target: { value: 'M51.1' } });
    await waitFor(
      () => {
        expect(onChange).toHaveBeenCalledWith('M51.1');
      },
      { timeout: 1500 },
    );
  });
});

describe('MedicationSelect', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth();
    (api.get as any).mockResolvedValue({
      data: [
        {
          id: 'med-1',
          name: 'DIPIRONA SODICA',
          dosage: '500mg',
          substanceWithDosage: 'DIPIRONA 500MG',
          laboratory: 'EMS',
          category: 'GENÉRICO',
          stripe: 'Sem Tarja',
          isActive: true,
        },
      ],
    });
  });

  it('autocompletes inline, searches via ANVISA modal, edits dosage, and removes item', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onRemove = vi.fn();

    renderWithProviders(
      <MedicationSelect value={{ name: '', dosage: '' }} onChange={onChange} onRemove={onRemove} />,
    );

    const nameInput = screen.getByPlaceholderText(/nome do medicamento/i);
    await user.type(nameInput, 'Dip');

    await waitFor(() => {
      expect(screen.getByText('DIPIRONA SODICA')).toBeInTheDocument();
    });

    await user.click(screen.getByText('DIPIRONA SODICA'));
    expect(onChange).toHaveBeenCalledWith('name', 'DIPIRONA SODICA');
    expect(onChange).toHaveBeenCalledWith('dosage', '500mg via oral conforme orientação médica');

    // Open ANVISA modal
    await user.click(screen.getByTitle('Pesquisar catálogo da ANVISA'));
    expect(screen.getByText('Pesquisar Medicamentos na ANVISA')).toBeInTheDocument();
    const modalInput = screen.getByPlaceholderText(/pesquise por nome comercial/i);
    await user.clear(modalInput);
    await user.type(modalInput, 'Dipirona');

    await waitFor(() => {
      expect(screen.getByText('DIPIRONA SODICA')).toBeInTheDocument();
    });
    await user.click(screen.getByText('DIPIRONA SODICA'));

    // Edit dosage and click remove
    fireEvent.change(screen.getByPlaceholderText(/posologia/i), { target: { value: '1 cp 8/8h' } });
    expect(onChange).toHaveBeenCalledWith('dosage', '1 cp 8/8h');

    await user.click(screen.getByTitle('Remover medicamento'));
    expect(onRemove).toHaveBeenCalled();
  });
});

describe('ClinicalHistoryDrawer', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders closed, loading, empty, and records with repeat prescription button', async () => {
    const user = userEvent.setup();
    const onRepeat = vi.fn();
    const onClose = vi.fn();

    mockUseMedicalRecords.mockReturnValueOnce({ data: undefined, isLoading: false });
    const { container, rerender } = renderWithProviders(
      <ClinicalHistoryDrawer isOpen={false} onClose={onClose} patientId="pat-1" onRepeatPrescription={onRepeat} />,
    );
    expect(container.firstChild).toBeNull();

    mockUseMedicalRecords.mockReturnValueOnce({ data: undefined, isLoading: true });
    rerender(<ClinicalHistoryDrawer isOpen={true} onClose={onClose} patientId="pat-1" onRepeatPrescription={onRepeat} />);
    expect(document.querySelector('.animate-spin')).toBeInTheDocument();

    mockUseMedicalRecords.mockReturnValueOnce({ data: { data: [] }, isLoading: false });
    rerender(<ClinicalHistoryDrawer isOpen={true} onClose={onClose} patientId="pat-1" onRepeatPrescription={onRepeat} />);
    expect(screen.getByText(/nenhum atendimento anterior/i)).toBeInTheDocument();

    mockUseMedicalRecords.mockReturnValueOnce({ data: { data: sampleRecords }, isLoading: false });
    rerender(<ClinicalHistoryDrawer isOpen={true} onClose={onClose} patientId="pat-1" onRepeatPrescription={onRepeat} />);

    expect(screen.getByText('CID: I10')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /repetir prescrição/i }));
    expect(onRepeat).toHaveBeenCalledWith([{ name: 'Losartana 50mg', dosage: '1 cp/dia' }]);
  });
});

describe('ExportRecordModal', () => {
  it('selects/deselects records and renders PDF download link', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();

    renderWithProviders(
      <ExportRecordModal
        patient={{ name: 'Maria Clara' }}
        records={sampleRecords as any}
        onClose={onClose}
      />,
    );

    expect(screen.getByTestId('pdf-download-link')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Desmarcar Todos' }));
    expect(screen.queryByTestId('pdf-download-link')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Selecionar Todos' }));
    expect(screen.getByTestId('pdf-download-link')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('StickyClinicalHeader', () => {
  it('renders patient safety flags, age, draft indicator, and actions', async () => {
    const user = userEvent.setup();
    const onClearDraft = vi.fn();
    const onToggleHistory = vi.fn();

    renderWithProviders(
      <StickyClinicalHeader
        patient={{ name: 'João Pedro', birthDate: '1990-01-15', cns: '700123456789000' }}
        anamnesis={{
          allergies: 'Penicilina',
          isOncological: true,
          isDiabetic: true,
          isHypertensive: true,
          isPcd: true,
        }}
        lastSavedAt="10:15:00"
        onClearDraft={onClearDraft}
        onToggleHistory={onToggleHistory}
      />,
    );

    expect(screen.getByText('João Pedro')).toBeInTheDocument();
    expect(screen.getByText('ALERGIA: Penicilina')).toBeInTheDocument();
    expect(screen.getByText('Oncológico')).toBeInTheDocument();
    expect(screen.getByText('Diabético')).toBeInTheDocument();
    expect(screen.getByText('Hipertenso')).toBeInTheDocument();
    expect(screen.getByText('PCD')).toBeInTheDocument();
    expect(screen.getByText('Rascunho salvo às 10:15:00')).toBeInTheDocument();

    await user.click(screen.getByTitle('Descartar rascunho local'));
    expect(onClearDraft).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /histórico clínico/i }));
    expect(onToggleHistory).toHaveBeenCalled();
  });
});

describe('Step1Anamnesis & Step3Review', () => {
  const baseAnamnesis: RecordAnamnesisState = {
    isHypertensive: true,
    isDiabetic: false,
    isSmoker: true,
    otherDiseases: 'Asma',
    isOncological: true,
    oncologicalStage: 'Estágio II',
    allergies: 'Dipirona',
    isPcd: true,
    pcdDescription: 'Motora',
    continuousMedications: ['Losartana 50mg'],
    bloodPressure: '120/80',
    glycemia: '95',
    weight: '72kg',
    height: '1.75m',
  };

  it('Step1Anamnesis renders view mode, edit mode, and enforces confirmation before advancing', async () => {
    const user = userEvent.setup();
    const setAnamnesis = vi.fn();
    const setEditing = vi.fn();
    const setReviewed = vi.fn();
    const onNext = vi.fn();

    const { rerender } = renderWithProviders(
      <Step1Anamnesis
        anamnesis={baseAnamnesis}
        setAnamnesis={setAnamnesis}
        hasAnamnesis={true}
        isAnamnesisEditing={false}
        setIsAnamnesisEditing={setEditing}
        clinicalDataReviewed={false}
        setClinicalDataReviewed={setReviewed}
        onNext={onNext}
      />,
    );

    expect(screen.getByText('Hipertenso')).toBeInTheDocument();
    expect(screen.getByText('Dipirona')).toBeInTheDocument();
    expect(screen.getByText('Losartana 50mg')).toBeInTheDocument();

    // Clicking next without reviewing shows error toast
    await user.click(screen.getByRole('button', { name: /avançar para atendimento/i }));
    expect(mockToast.error).toHaveBeenCalledWith('Você precisa confirmar os dados clínicos antes de avançar.');
    expect(onNext).not.toHaveBeenCalled();

    // Toggle edit mode
    await user.click(screen.getByRole('button', { name: 'Alterar Dados' }));
    expect(setEditing).toHaveBeenCalledWith(true);

    // Rerender in edit mode + reviewed
    rerender(
      <Step1Anamnesis
        anamnesis={baseAnamnesis}
        setAnamnesis={setAnamnesis}
        hasAnamnesis={true}
        isAnamnesisEditing={true}
        setIsAnamnesisEditing={setEditing}
        clinicalDataReviewed={true}
        setClinicalDataReviewed={setReviewed}
        onNext={onNext}
      />,
    );

    await user.click(screen.getByLabelText('Diabético'));
    await user.click(screen.getByLabelText('Hipertenso'));
    await user.click(screen.getByLabelText('Fumante'));
    await user.click(screen.getByLabelText('Paciente Oncológico'));
    await user.click(screen.getByLabelText('Pessoa com Deficiência'));
    fireEvent.change(screen.getByPlaceholderText('Ex: Dipirona...'), { target: { value: 'Nenhuma' } });
    fireEvent.change(screen.getByPlaceholderText('Ex: Asma...'), { target: { value: 'Rinite' } });
    fireEvent.change(screen.getByPlaceholderText('Ex: 120/80 mmHg'), { target: { value: '120/80' } });
    fireEvent.change(screen.getByPlaceholderText('Ex: 90 mg/dL'), { target: { value: '90' } });
    fireEvent.change(screen.getByPlaceholderText('Ex: 70 kg'), { target: { value: '70' } });
    fireEvent.change(screen.getByPlaceholderText('Ex: 1.75 m'), { target: { value: '1.75' } });
    fireEvent.change(screen.getByPlaceholderText('Descrição da deficiência'), { target: { value: 'Visual' } });
    const stageSelect = screen.getByDisplayValue('Estágio II');
    fireEvent.change(stageSelect, { target: { value: 'Estágio III' } });
    const continuousTextarea = screen.getByDisplayValue('Losartana 50mg');
    fireEvent.change(continuousTextarea, { target: { value: 'Losartana 50mg\nAAS 100mg' } });
    expect(setAnamnesis).toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: /avançar para atendimento/i }));
    expect(onNext).toHaveBeenCalled();
  });

  it('Step3Review displays full summary and triggers callbacks', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();

    renderWithProviders(
      <Step3Review
        observation="Evolução clínica detalhada"
        selectedCids={['I10 - Hipertensão', 'E11 - Diabetes', 'Z00 - Exame']}
        hasReturn={true}
        returnValue="15"
        returnUnit="DIAS"
        returnPriority="URGENCIA"
        isOci={true}
        medications={[{ name: 'Dipirona', dosage: '500mg' }]}
        medicationsJustification="Dor"
        requestedExams={['0202010295 - GLICOSE']}
        examsJustification="Controle"
        files={[new File(['abc'], 'exame.pdf', { type: 'application/pdf' })]}
        isPending={false}
        onBack={onBack}
        onSelectPrescription={vi.fn()}
        onSelectCertificate={vi.fn()}
        onSelectAttendanceDeclaration={vi.fn()}
        onSelectMedicalReport={vi.fn()}
        onSelectApacReport={vi.fn()}
      />,
    );

    expect(screen.getByText('Evolução clínica detalhada')).toBeInTheDocument();
    expect(screen.getByText('CID Primário')).toBeInTheDocument();
    expect(screen.getByText('CID Secundário')).toBeInTheDocument();
    expect(screen.getByText('CID Causas Associadas')).toBeInTheDocument();
    expect(screen.getByText('15 DIAS')).toBeInTheDocument();
    expect(screen.getByText('Urgência')).toBeInTheDocument();
    expect(screen.getByText('Atendimento OCI')).toBeInTheDocument();
    expect(screen.getByText('exame.pdf')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Voltar e Editar' }));
    expect(onBack).toHaveBeenCalled();
  });
});
