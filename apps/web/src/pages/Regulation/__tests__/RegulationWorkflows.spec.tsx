import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';
import { SolicitorInbox } from '../SolicitorInbox';
import { ChangeProcedurePage } from '../ChangeProcedurePage';
import { EsusImportPage } from '../EsusImportPage';
import { TriageSplitDrawer } from '../TriageSplitDrawer';
import { esusImportService } from '../../../services/esusImport';

const mockUseRegulationMyCenter = vi.fn();
const mockCancelBySolicitor = vi.fn();
const mockUseRegulationRequest = vi.fn();
const mockChangeProcedure = vi.fn();
const mockUseEsusConfig = vi.fn();
const mockUseEsusImportJobs = vi.fn();
const mockUseRunEsusImport = vi.fn();

vi.mock('../../../hooks/useRegulation', () => ({
  useRegulationMyCenter: () => mockUseRegulationMyCenter(),
  useCancelBySolicitor: () => ({ mutateAsync: mockCancelBySolicitor, isPending: false }),
  useRegulationRequest: (...args: any[]) => mockUseRegulationRequest(...args),
  useChangeRegulationProcedure: () => ({ mutateAsync: mockChangeProcedure, isPending: false }),
}));

vi.mock('../../../hooks/useProcedures', () => ({
  useProcedures: () => ({
    data: {
      data: [
        { id: 'proc-1', code: '0301010072', name: 'CONSULTA CARDIOLOGIA', requiresRegulation: true },
        { id: 'proc-2', code: '0301010080', name: 'CONSULTA DERMATOLOGIA', requiresRegulation: true },
        { id: 'proc-3', code: '0206010079', name: 'TOMOGRAFIA CRANIO', requiresRegulation: true },
        { id: 'proc-4', code: '0401010015', name: 'CIRURGIA PEQUENA', requiresRegulation: true },
      ],
    },
  }),
  useProcedureGroups: () => ({
    data: [
      { id: 'grp-1', groupCode: '0206', name: 'TOMOGRAFIA' },
      { id: 'grp-2', groupCode: '0301', name: 'CONSULTAS' },
    ],
  }),
}));

vi.mock('../../../hooks/useEsusImport', () => ({
  useEsusConfig: () => mockUseEsusConfig(),
  useEsusImportJobs: () => mockUseEsusImportJobs(),
  useRunEsusImport: () => mockUseRunEsusImport(),
}));

vi.mock('../../../services/esusImport', () => ({
  esusImportService: {
    fetchPreview: vi.fn(),
  },
}));

vi.mock('../RequestDetailsModal', () => ({
  RequestDetailsModal: () => null,
}));
vi.mock('../BookSlotModal', () => ({
  BookSlotModal: ({ isOpen }: any) => (isOpen ? <div>BookSlot Mock</div> : null),
}));
vi.mock('../RegulationRequestPrintModal', () => ({
  RegulationRequestPrintModal: ({ isOpen }: any) => (isOpen ? <div>Print Mock</div> : null),
}));
vi.mock('../components/RegulationAttachmentPreview', () => ({
  RegulationAttachmentRow: ({ attachment, onPreview }: any) => (
    <button type="button" onClick={() => onPreview(attachment)}>
      {attachment.fileName}
    </button>
  ),
}));
vi.mock('../../MedicalRecords/AttachmentViewer', () => ({
  AttachmentViewer: ({ file, onClose }: any) => (
    <div>
      <span>Viewer: {file.name}</span>
      <button type="button" onClick={onClose}>Fechar Viewer</button>
    </div>
  ),
}));
vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn(),
    info: vi.fn(),
  },
}));

const sampleSolicitorRequests = [
  {
    id: 'req-1',
    protocolNumber: 'REG-2026-0001',
    status: 'PENDENTE_REGULACAO',
    priority: 'URGENCIA',
    type: 'CONSULTA',
    createdAt: '2026-06-15T10:00:00.000Z',
    patient: { id: 'p-1', name: 'MARIA ALFA', cpf: '12345678901', cns: '700000000000001' },
    procedure: { id: 'proc-1', code: '0301010072', name: 'CONSULTA CARDIOLOGIA', requiresRegulation: false },
  },
  {
    id: 'req-2',
    protocolNumber: 'REG-2026-0002',
    status: 'DEVOLVIDA',
    priority: 'PRIORITARIO',
    type: 'EXAME',
    createdAt: '2026-06-14T10:00:00.000Z',
    patient: { id: 'p-2', name: 'JOÃO BETA', cpf: '98765432100', cns: '700000000000002' },
    procedureGroup: { id: 'grp-1', name: 'TOMOGRAFIA' },
    groupProcedures: [
      { id: 'gp-1', name: 'TOMO CRANIO', code: '0206010079' },
      { id: 'gp-2', name: 'TOMO TORAX', code: '0206020031' },
    ],
  },
  {
    id: 'req-3',
    protocolNumber: 'REG-2026-0003',
    status: 'AGENDADA',
    priority: 'ELETIVO',
    type: 'EXAME',
    confirmationToken: 'SB-1234-ABCD',
    createdAt: '2026-06-10T10:00:00.000Z',
    patient: { id: 'p-3', name: 'CARLOS GAMA', cpf: '11122233344', cns: '700000000000003' },
    procedure: { id: 'proc-lab', code: '0202010010', name: 'HEMOGRAMA COMPLETO', requiresRegulation: true },
  },
  {
    id: 'req-4',
    protocolNumber: 'REG-2026-0004',
    status: 'NEGADA',
    priority: 'ELETIVO',
    type: 'PROCEDIMENTO',
    createdAt: '2026-06-05T10:00:00.000Z',
    patient: { id: 'p-4', name: 'ANA DELTA', cpf: '55566677788', cns: '700000000000004' },
    procedure: { id: 'proc-4', code: '0401010015', name: 'CIRURGIA PEQUENA', requiresRegulation: true },
  },
];

describe('SolicitorInbox', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access', 'regulation-solicitor:write'] });
    mockCancelBySolicitor.mockResolvedValue({});
    mockUseRegulationMyCenter.mockReturnValue({
      isLoading: false,
      refetch: vi.fn(),
      data: { data: sampleSolicitorRequests },
    });
  });

  it('renders requests, filters by tab/status/type/search, sorts, and cancels a request', async () => {
    renderWithProviders(<SolicitorInbox />);

    expect(screen.getByText('Minhas Solicitações de Regulação')).toBeInTheDocument();
    expect(screen.getAllByText('MARIA ALFA').length).toBeGreaterThan(0);

    // Filter by tabs
    fireEvent.click(screen.getByRole('button', { name: /Devolvidas/i }));
    expect(screen.getAllByText('JOÃO BETA').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: /Todas/i }));

    // Filter by type and status dropdowns
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[1], { target: { value: 'LABORATORIAL' } });
    expect(screen.getAllByText('CARLOS GAMA').length).toBeGreaterThan(0);
    fireEvent.change(selects[1], { target: { value: 'CIRURGICO' } });
    expect(screen.getAllByText('ANA DELTA').length).toBeGreaterThan(0);
    fireEvent.change(selects[1], { target: { value: 'ALL' } });

    // Search
    fireEvent.change(screen.getByPlaceholderText(/Buscar por protocolo/i), { target: { value: 'MARIA' } });
    expect(screen.getAllByText('MARIA ALFA').length).toBeGreaterThan(0);
    fireEvent.change(screen.getByPlaceholderText(/Buscar por protocolo/i), { target: { value: '' } });

    // Sort by clicking table headers
    fireEvent.click(screen.getByText('Protocolo'));
    fireEvent.click(screen.getByText('Paciente'));
    fireEvent.click(screen.getByText('Prioridade'));

    // Open cancel modal and submit
    const cancelBtns = screen.getAllByTitle('Cancelar Solicitação');
    fireEvent.click(cancelBtns[0]);
    expect(screen.getByText('Cancelar Solicitação')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Informe o motivo pelo qual/i), {
      target: { value: 'Paciente desistiu do atendimento' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Cancelamento/i }));

    await waitFor(() => {
      expect(mockCancelBySolicitor).toHaveBeenCalledWith({
        id: expect.any(String),
        justification: 'Paciente desistiu do atendimento',
      });
    });
  });

  it('renders loading and empty states', () => {
    mockUseRegulationMyCenter.mockReturnValueOnce({ isLoading: true, refetch: vi.fn(), data: undefined });
    const { rerender } = renderWithProviders(<SolicitorInbox />);
    expect(screen.getByText(/Carregando solicitações da unidade/i)).toBeInTheDocument();

    mockUseRegulationMyCenter.mockReturnValueOnce({ isLoading: false, refetch: vi.fn(), data: { data: [] } });
    rerender(<SolicitorInbox />);
    expect(screen.getByText(/Nenhuma solicitação encontrada/i)).toBeInTheDocument();
  });
});

describe('ChangeProcedurePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockChangeProcedure.mockResolvedValue({});
    mockUseRegulationRequest.mockReturnValue({
      isLoading: false,
      data: {
        id: 'req-1',
        protocolNumber: 'REG-2026-0001',
        status: 'PENDENTE_REGULACAO',
        type: 'CONSULTA',
        procedureId: 'proc-1',
        priority: 'ELETIVO',
        cid10: 'I10',
        clinicalJustification: 'Paciente com hipertensão',
        createdAt: '2026-06-15T10:00:00.000Z',
        patient: { name: 'MARIA ALFA', cpf: '12345678901' },
        procedure: { id: 'proc-1', code: '0301010072', name: 'CONSULTA CARDIOLOGIA', requiresRegulation: true },
        requestingHealthCenter: { name: 'UBS Central' },
        attachments: [{ id: 'att-1', fileName: 'ecg.pdf', fileUrl: '/files/ecg.pdf', fileType: 'application/pdf' }],
        statusHistory: [
          {
            id: 'h-1',
            newStatus: 'PENDENTE_REGULACAO',
            justification: 'Solicitação criada',
            createdAt: '2026-06-15T10:00:00.000Z',
            actionByUser: { name: 'Dr. João' },
          },
        ],
      },
    });
  });

  it('switches procedure type, selects new procedure, previews attachment, and submits change', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/regulation/requests/:id/change-procedure" element={<ChangeProcedurePage />} />
        <Route path="/regulation/inbox" element={<div>Inbox Destino</div>} />
      </Routes>,
      { routerProps: { initialEntries: ['/regulation/requests/req-1/change-procedure'] } },
    );

    expect(screen.getByText('Alteração de Procedimento da Requisição')).toBeInTheDocument();
    expect(screen.getByText('MARIA ALFA')).toBeInTheDocument();

    // Preview attachment
    fireEvent.click(screen.getByText('ecg.pdf'));
    expect(screen.getByText('Viewer: ecg.pdf')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Fechar Viewer'));

    // Switch type to EXAME and select TOMOGRAFIA
    fireEvent.click(screen.getByRole('button', { name: 'EXAME' }));
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'PROC:proc-3' } });

    // Adjust CID and priority
    fireEvent.change(screen.getByPlaceholderText(/Ex: M54.5/i), { target: { value: 'R51' } });
    fireEvent.change(selects[1], { target: { value: 'PRIORITARIO' } });

    // Fill justification and submit
    fireEvent.change(screen.getByPlaceholderText(/Digite a justificativa detalhada/i), {
      target: { value: 'Readequação técnica para tomografia de crânio.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Salvar Alteração de Procedimento/i }));

    await waitFor(() => {
      expect(mockChangeProcedure).toHaveBeenCalledWith({
        id: 'req-1',
        payload: expect.objectContaining({
          newProcedureId: 'proc-3',
          newType: 'EXAME',
          adjustedPriority: 'PRIORITARIO',
          adjustedCid10: 'R51',
        }),
      });
      expect(screen.getByText('Inbox Destino')).toBeInTheDocument();
    });
  });

  it('renders not found state when request is missing', () => {
    mockUseRegulationRequest.mockReturnValueOnce({ isLoading: false, data: null });
    renderWithProviders(
      <Routes>
        <Route path="/regulation/requests/:id/change-procedure" element={<ChangeProcedurePage />} />
      </Routes>,
      { routerProps: { initialEntries: ['/regulation/requests/req-404/change-procedure'] } },
    );
    expect(screen.getByText('Solicitação não encontrada')).toBeInTheDocument();
  });
});

describe('EsusImportPage', () => {
  const mockStartImport = vi.fn();
  const mockCancelImport = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseEsusConfig.mockReturnValue({
      isLoading: false,
      data: { cityName: 'São Bento', cityCode: '251390', openSearchUrl: 'https://esus.example' },
    });
    mockUseEsusImportJobs.mockReturnValue({
      isLoading: false,
      data: [
        {
          id: 'job-1',
          startedAt: '2026-06-10T10:00:00.000Z',
          dateRangeStart: '2025-05-01',
          dateRangeEnd: '2026-06-10',
          totalRecordsProcessed: 1000,
          totalRecordsFound: 1000,
          patientsCreated: 400,
          patientsDeceasedSkipped: 5,
          requestsCreated: 300,
          status: 'COMPLETED',
          createdByUser: { name: 'Admin' },
        },
      ],
    });
    mockUseRunEsusImport.mockReturnValue({
      isRunning: false,
      progress: { stage: '', batchIndex: 0, totalBatches: 0, current: 0, total: 0, percent: 0 },
      totals: {
        patientsCreated: 0,
        patientsUpdated: 0,
        patientsDeceasedSkipped: 0,
        doctorsProcessed: 0,
        proceduresCreated: 0,
        healthCentersCreated: 0,
        requestsCreated: 0,
        requestsUpdated: 0,
        requestsSkippedStatus: 0,
      },
      logs: [],
      startImport: mockStartImport,
      cancelImport: mockCancelImport,
    });
    (esusImportService.fetchPreview as any).mockResolvedValue({
      dateFieldUsed: 'dtSolicitacao',
      totalHits: 500,
      livingCount: 490,
      deceasedCount: 10,
      eligibleRequestsCount: 250,
      statusBuckets: [
        { key: 'Lista de Espera', doc_count: 150 },
        { key: 'Aguardando Autorização', doc_count: 80 },
        { key: 'Devolvida', doc_count: 15 },
        { key: 'Agendamento Cancelado', doc_count: 5 },
        { key: 'Finalizada', doc_count: 250 },
      ],
    });
  });

  it('switches presets/entities, runs preview, and starts import', async () => {
    renderWithProviders(<EsusImportPage />);

    expect(screen.getByText('Importação de Dados do e-SUS Regulação')).toBeInTheDocument();
    expect(screen.getByText('Concluído')).toBeInTheDocument();

    // Presets & date criteria
    fireEvent.click(screen.getByRole('button', { name: /Últimos 12 meses/i }));
    fireEvent.click(screen.getByRole('button', { name: /Últimos 6 meses/i }));
    fireEvent.click(screen.getByRole('button', { name: /Últimos 30 dias/i }));
    fireEvent.click(screen.getByRole('button', { name: /^Tudo$/i }));
    fireEvent.click(screen.getByText('Ambas as Datas'));
    fireEvent.click(screen.getByText('Data de Marcação'));
    fireEvent.click(screen.getByText('Toda a Base Municipal'));
    fireEvent.click(screen.getByText('Data da Solicitação'));
    fireEvent.click(screen.getByRole('button', { name: /Apenas Pacientes/i }));
    fireEvent.click(screen.getByRole('button', { name: /Apenas Médicos e Procedimentos/i }));
    fireEvent.click(screen.getByRole('button', { name: /Selecionar tudo/i }));

    // Run preview
    fireEvent.click(screen.getByRole('button', { name: /Analisar & Pré-visualizar Dados/i }));
    await waitFor(() => {
      expect(screen.getByText('2. Diagnóstico Pré-Importação Concluído')).toBeInTheDocument();
      expect(screen.getByText('Lista de Espera')).toBeInTheDocument();
    });

    // Start import
    fireEvent.click(screen.getByRole('button', { name: /Confirmar & Iniciar Ingestão/i }));
    expect(mockStartImport).toHaveBeenCalled();
  });

  it('renders live running progress panel and cancel button', () => {
    mockUseRunEsusImport.mockReturnValue({
      isRunning: true,
      progress: { stage: 'Importando lote', batchIndex: 1, totalBatches: 3, current: 500, total: 1500, percent: 33 },
      totals: {
        patientsCreated: 120,
        patientsUpdated: 30,
        patientsDeceasedSkipped: 2,
        doctorsProcessed: 10,
        proceduresCreated: 5,
        healthCentersCreated: 1,
        requestsCreated: 80,
        requestsUpdated: 20,
        requestsSkippedStatus: 50,
      },
      logs: [{ id: 'l1', timestamp: '10:00:01', type: 'success', message: 'Lote 1 importado' }],
      startImport: mockStartImport,
      cancelImport: mockCancelImport,
    });

    renderWithProviders(<EsusImportPage />);
    expect(screen.getByText('Sincronização em Andamento via Navegador')).toBeInTheDocument();
    expect(screen.getByText('Lote 1 importado')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Interromper/i }));
    expect(mockCancelImport).toHaveBeenCalled();
  });
});

describe('TriageSplitDrawer', () => {
  it('renders request details and fires action callbacks', () => {
    const onClose = vi.fn();
    const onEvaluate = vi.fn();
    const onBookSlot = vi.fn();
    const onPrint = vi.fn();
    const onNextPending = vi.fn();
    window.open = vi.fn();

    const req: any = {
      id: 'req-1',
      protocolNumber: 'REG-2026-0001',
      status: 'PENDENTE_REGULACAO',
      priority: 'URGENCIA',
      type: 'EXAME',
      cid10: 'I10',
      clinicalJustification: 'Paciente com dor torácica',
      createdAt: '2026-06-15T10:00:00.000Z',
      confirmationToken: 'SB-9999-XXXX',
      scheduledDate: '2026-07-10',
      scheduledTime: '08:00',
      patient: { name: 'MARIA ALFA', cpf: '12345678901', cns: '700000000000001' },
      procedureGroup: { name: 'TOMOGRAFIA' },
      groupProcedures: [{ name: 'TOMO CRANIO' }],
      requestingHealthCenter: { name: 'UBS Central' },
    };

    const { rerender } = renderWithProviders(
      <TriageSplitDrawer
        request={req}
        onClose={onClose}
        onEvaluate={onEvaluate}
        onBookSlot={onBookSlot}
        onPrint={onPrint}
        onNextPending={onNextPending}
        hasNextPending={true}
      />,
    );

    expect(screen.getByText(/Triagem Rápida — MARIA ALFA/i)).toBeInTheDocument();
    expect(screen.getByText('CID-10: I10')).toBeInTheDocument();
    expect(screen.getByText(/SB-9999-XXXX/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Avaliar \/ Decidir/i }));
    expect(onEvaluate).toHaveBeenCalledWith(req);

    fireEvent.click(screen.getByRole('button', { name: /WhatsApp/i }));
    expect(window.open).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Imprimir/i }));
    expect(onPrint).toHaveBeenCalledWith(req);

    fireEvent.click(screen.getByRole('button', { name: /Próxima pendente/i }));
    expect(onNextPending).toHaveBeenCalled();

    // Rerender as PENDENTE_AGENDAMENTO to test BookSlot button
    rerender(
      <TriageSplitDrawer
        request={{ ...req, status: 'PENDENTE_AGENDAMENTO' }}
        onClose={onClose}
        onEvaluate={onEvaluate}
        onBookSlot={onBookSlot}
        onPrint={onPrint}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: /Agendar Vaga/i }));
    expect(onBookSlot).toHaveBeenCalled();
  });
});
