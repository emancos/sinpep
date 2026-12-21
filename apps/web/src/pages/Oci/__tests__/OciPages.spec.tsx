import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';
import { OciListPage } from '../OciListPage';
import { EditOciEpisodePage } from '../EditOciEpisodePage';
import { OciAttachmentsSection } from '../components/OciAttachmentsSection';
import { ociService } from '../../../services/oci';
import api from '../../../services/api';

vi.mock('../../../services/oci', () => ({
  formatOciStatus: (s: string) => s.replace(/_/g, ' '),
  ociService: {
    getKanbanBoard: vi.fn(),
    listEpisodes: vi.fn(),
    listDefinitions: vi.fn(),
    transitionEpisodeStatus: vi.fn(),
    listApacNumbers: vi.fn(),
    importApacRangeTxt: vi.fn(),
    updateDefinitionScope: vi.fn(),
    getEpisodeById: vi.fn(),
    updateEpisode: vi.fn(),
  },
}));

vi.mock('../../../services/api', () => ({
  default: {
    get: vi.fn().mockResolvedValue({ data: [] }),
  },
}));

const makeEpisode = (overrides: Record<string, any> = {}) => ({
  id: 'ep-1',
  protocolNumber: 'OCI-2026-0001',
  status: 'SOLICITADA',
  executionScope: 'MUNICIPAL',
  cid10Primary: 'I10',
  cid10Secondary: 'E11',
  cid10Associated: 'Z00',
  clinicalHypothesis: 'Hipertensão refratária',
  clinicalJustification: 'Paciente com PA elevada mesmo com terapia tripla.',
  conservativeTreatmentNotes: 'Losartana + anlodipino',
  sisregKey: 'SIS-123',
  externalExecutingUnitName: 'Policlínica',
  externalExecutingUnitCnes: '1234567',
  apacNumber: '252670087701-9',
  slaDeadlineDate: '2026-08-15',
  sla: { semaphore: 'VERDE', daysRemaining: 25, daysElapsed: 5 },
  mandatoryProgress: { done: 1, total: 2 },
  patient: { id: 'pat-1', name: 'MARIA SILVA', cpf: '12345678901' },
  definition: {
    id: 'def-1',
    formattedCode: '09.02.01.002-6',
    name: 'OCI AVALIAÇÃO CARDIOLÓGICA',
    specialtyArea: 'CARDIOLOGIA',
    slaDays: 60,
  },
  ...overrides,
});

const mockDefinitions = [
  {
    id: 'def-1',
    sigtapCode: '0902010026',
    formattedCode: '09.02.01.002-6',
    name: 'OCI AVALIAÇÃO CARDIOLÓGICA',
    specialtyArea: 'CARDIOLOGIA',
    defaultExecutionScope: 'MUNICIPAL',
    slaDays: 60,
    minAge: 18,
    maxAge: 130,
    genderAllowed: 'AMBOS',
    clinicalCriteria: ['Pressão arterial refratária'],
    procedures: [
      { id: 'p1', sigtapCode: '0301010072', name: 'CONSULTA CARDIO', category: 'CONSULTA', isMandatory: true },
      { id: 'p2', sigtapCode: '0211020036', name: 'ECG', category: 'EXAME', isMandatory: false },
    ],
  },
  {
    id: 'def-2',
    sigtapCode: '0903010011',
    formattedCode: '09.03.01.001-1',
    name: 'OCI ORTOPEDIA',
    specialtyArea: 'ORTOPEDIA',
    defaultExecutionScope: 'REGIONAL_EXTERNA',
    slaDays: 30,
    genderAllowed: 'F',
    procedures: [],
  },
];

describe('OciListPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access'] });
    window.alert = vi.fn();

    const ep1 = makeEpisode();
    const ep2 = makeEpisode({
      id: 'ep-2',
      protocolNumber: 'OCI-2026-0002',
      status: 'EM_EXECUCAO',
      executionScope: 'REGIONAL_EXTERNA',
      sla: { semaphore: 'VERMELHO', daysRemaining: -3, daysElapsed: 63 },
      patient: { id: 'pat-2', name: 'JOÃO SOUZA', cpf: '99988877766' },
    });

    (ociService.getKanbanBoard as any).mockResolvedValue({
      columns: [
        { key: 'SOLICITADA', title: 'Solicitada', count: 7, items: Array.from({ length: 7 }, (_, i) => makeEpisode({ id: `ep-s-${i}`, protocolNumber: `OCI-S-${i + 1}` })) },
        { key: 'EM_EXECUCAO', title: 'Em Execução', count: 1, items: [ep2] },
        { key: 'FATURADA', title: 'Faturada', count: 0, items: [] },
      ],
    });
    (ociService.listEpisodes as any).mockResolvedValue({
      items: [ep1, ep2],
      summary: { total: 2, municipal: 1, regional: 1, active: 2, slaCritical: 1, readyForApac: 1 },
    });
    (ociService.listDefinitions as any).mockResolvedValue(mockDefinitions);
    (ociService.transitionEpisodeStatus as any).mockResolvedValue({});
    (ociService.updateDefinitionScope as any).mockResolvedValue({});
    (ociService.listApacNumbers as any).mockResolvedValue({
      summary: { total: 10, available: 8, inUse: 2, batchesCount: 1 },
      items: [
        { id: 'a1', apacNumber: '252670087701-9', status: 'DISPONIVEL', episode: null },
        { id: 'a2', apacNumber: '252670087702-7', status: 'EM_USO', episode: { id: 'ep-1', protocolNumber: 'OCI-2026-0001', patientName: 'MARIA SILVA' } },
      ],
    });
    (ociService.importApacRangeTxt as any).mockResolvedValue({
      rangeStart: '252670087701',
      rangeEnd: '252670087750',
      insertedCount: 48,
      skippedCount: 2,
    });
  });

  it('renders KPIs, Kanban lanes, pagination, expand/collapse, and quick transition', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/oci" element={<OciListPage />} />
        <Route path="/oci/:id" element={<div>Detalhe OCI</div>} />
        <Route path="/oci/new" element={<div>Nova OCI</div>} />
        <Route path="/oci/indicators" element={<div>Indicadores</div>} />
      </Routes>,
      { routerProps: { initialEntries: ['/oci'] } },
    );

    await waitFor(() => {
      expect(screen.getByText('Gestão de OCIs (PMAE / Agora Tem Especialistas)')).toBeInTheDocument();
      expect(screen.getByText('OCI-S-1')).toBeInTheDocument();
    });

    // Pagination next/prev on SOLICITADA lane (7 items, pageSize 6)
    fireEvent.click(screen.getByRole('button', { name: /Próxima/i }));
    expect(screen.getByText('OCI-S-7')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Anterior/i }));
    expect(screen.getByText('OCI-S-1')).toBeInTheDocument();

    // Quick transition
    const advanceButtons = screen.getAllByRole('button', { name: /Avançar/i });
    fireEvent.click(advanceButtons[0]);
    await waitFor(() => {
      expect(ociService.transitionEpisodeStatus).toHaveBeenCalledWith('ep-s-0', 'EM_EXECUCAO');
    });

    // Collapse all & Expand with items
    fireEvent.click(screen.getByRole('button', { name: /Recolher todas/i }));
    expect(screen.queryByText('OCI-S-1')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Expandir etapas com itens/i }));
    expect(screen.getByText('OCI-S-1')).toBeInTheDocument();

    // Toggle individual lane
    fireEvent.click(screen.getByText('Faturada'));
    expect(screen.getByText(/Nenhum episódio nesta etapa/i)).toBeInTheDocument();
  });

  it('filters and switches between Episodes, Catalog (with modal & scope toggle), and APAC Numbers tabs', async () => {
    renderWithProviders(<OciListPage />);

    await waitFor(() => expect(screen.getByText('OCI-S-1')).toBeInTheDocument());

    // Filters
    fireEvent.change(screen.getByPlaceholderText(/Buscar por paciente/i), { target: { value: 'MARIA' } });
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'MUNICIPAL' } });
    fireEvent.change(selects[1], { target: { value: 'CARDIOLOGIA' } });
    fireEvent.change(selects[2], { target: { value: 'VERDE' } });

    // Switch to Episodes table tab
    fireEvent.click(screen.getByRole('button', { name: /Tabela/i }));
    await waitFor(() => {
      expect(screen.getByText('OCI-2026-0001')).toBeInTheDocument();
      expect(screen.getByText('MARIA SILVA')).toBeInTheDocument();
    });

    // Switch to Catalog tab
    fireEvent.click(screen.getByRole('button', { name: /Catálogo/i }));
    await waitFor(() => expect(screen.getByText('OCI AVALIAÇÃO CARDIOLÓGICA')).toBeInTheDocument());

    // Toggle scope button
    fireEvent.click(screen.getByRole('button', { name: /MUNICIPAL \(São Bento\)/i }));
    await waitFor(() => {
      expect(ociService.updateDefinitionScope).toHaveBeenCalledWith('def-1', {
        defaultExecutionScope: 'REGIONAL_EXTERNA',
      });
    });

    // Open catalog detail modal
    fireEvent.click(screen.getByText('OCI AVALIAÇÃO CARDIOLÓGICA'));
    expect(screen.getByText('Critérios Clínicos de Inclusão')).toBeInTheDocument();
    expect(screen.getByText('CONSULTA CARDIO')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));

    // Switch to APAC_NUMBERS tab
    fireEvent.click(screen.getByRole('button', { name: /Numeração APAC/i }));
    await waitFor(() => {
      expect(screen.getByText('252670087701-9')).toBeInTheDocument();
      expect(screen.getByText('252670087702-7')).toBeInTheDocument();
    });

    // Import APAC file
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['252670087701\n252670087702'], 'faixa.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [file] } });
    await waitFor(() => {
      expect(ociService.importApacRangeTxt).toHaveBeenCalledWith(file);
      expect(screen.getByText(/Faixa importada/i)).toBeInTheDocument();
    });
  });

  it('shows empty state in Episodes table and handles transition error', async () => {
    (ociService.listEpisodes as any).mockResolvedValue({
      items: [],
      summary: { total: 0, municipal: 0, regional: 0, active: 0, slaCritical: 0, readyForApac: 0 },
    });
    (ociService.transitionEpisodeStatus as any).mockRejectedValue({
      response: { data: { message: 'Falha ao mover' } },
    });

    renderWithProviders(<OciListPage />);
    await waitFor(() => expect(screen.getByText('OCI-S-1')).toBeInTheDocument());

    fireEvent.click(screen.getAllByRole('button', { name: /Avançar/i })[0]);
    await waitFor(() => expect(window.alert).toHaveBeenCalledWith('Falha ao mover'));

    fireEvent.click(screen.getByRole('button', { name: /Tabela/i }));
    expect(screen.getByText(/Nenhum episódio OCI encontrado/i)).toBeInTheDocument();
  });
});

describe('EditOciEpisodePage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access'] });
    (api.get as any).mockResolvedValue({ data: [] });
  });

  it('loads episode, fills fields, uses available APAC, and submits successfully', async () => {
    (ociService.getEpisodeById as any).mockResolvedValue(makeEpisode({ apacNumber: '' }));
    (ociService.listApacNumbers as any).mockResolvedValue({
      items: [{ id: 'a1', apacNumber: '252670087799-1', status: 'DISPONIVEL' }],
    });
    (ociService.updateEpisode as any).mockResolvedValue(makeEpisode());

    renderWithProviders(
      <Routes>
        <Route path="/oci/:id/edit" element={<EditOciEpisodePage />} />
        <Route path="/oci/:id" element={<div>Episódio Salvo</div>} />
      </Routes>,
      { routerProps: { initialEntries: ['/oci/ep-1/edit'] } },
    );

    await waitFor(() => {
      expect(screen.getByText(/Editar Episódio OCI — OCI-2026-0001/i)).toBeInTheDocument();
    });

    // Click "Usar Livre"
    fireEvent.click(screen.getByRole('button', { name: /Usar Livre/i }));
    expect(screen.getByPlaceholderText(/252670087701-9/i)).toHaveValue('252670087799-1');

    // Submit
    fireEvent.click(screen.getByRole('button', { name: /Salvar Alterações/i }));
    await waitFor(() => {
      expect(ociService.updateEpisode).toHaveBeenCalledWith(
        'ep-1',
        expect.objectContaining({
          cid10Primary: 'I10',
          apacNumber: '252670087799-1',
        }),
      );
      expect(screen.getByText('Episódio Salvo')).toBeInTheDocument();
    });
  });

  it('validates short clinical justification and shows API error', async () => {
    (ociService.getEpisodeById as any).mockResolvedValue(
      makeEpisode({ clinicalJustification: 'Curta' }),
    );
    (ociService.listApacNumbers as any).mockResolvedValue({ items: [] });

    renderWithProviders(
      <Routes>
        <Route path="/oci/:id/edit" element={<EditOciEpisodePage />} />
      </Routes>,
      { routerProps: { initialEntries: ['/oci/ep-1/edit'] } },
    );

    await waitFor(() => expect(screen.getByText(/Editar Episódio OCI/i)).toBeInTheDocument());

    fireEvent.click(screen.getByRole('button', { name: /Salvar Alterações/i }));
    expect(screen.getByText(/Justificativa Clínica \(mín. 10 caracteres\)/i)).toBeInTheDocument();
  });

  it('renders locked state and error when episode fails to load', async () => {
    (ociService.getEpisodeById as any).mockResolvedValueOnce(
      makeEpisode({ status: 'FATURADA', isLocked: true }),
    );
    (ociService.listApacNumbers as any).mockResolvedValue({ items: [] });

    const { unmount } = renderWithProviders(
      <Routes>
        <Route path="/oci/:id/edit" element={<EditOciEpisodePage />} />
      </Routes>,
      { routerProps: { initialEntries: ['/oci/ep-1/edit'] } },
    );

    await waitFor(() => expect(screen.getByText(/está bloqueado para edição/i)).toBeInTheDocument());
    expect(screen.getByRole('button', { name: /Salvar Alterações/i })).toBeDisabled();
    unmount();

    (ociService.getEpisodeById as any).mockRejectedValueOnce({
      response: { data: { message: 'Episódio não localizado' } },
    });
    renderWithProviders(
      <Routes>
        <Route path="/oci/:id/edit" element={<EditOciEpisodePage />} />
      </Routes>,
      { routerProps: { initialEntries: ['/oci/ep-404/edit'] } },
    );
    await waitFor(() => expect(screen.getByText('Episódio não localizado')).toBeInTheDocument());
  });
});

describe('OciAttachmentsSection', () => {
  it('renders empty state, populated attachments, upload controls, and image/PDF previews', () => {
    const onUpload = vi.fn();
    const onView = vi.fn();
    const onDelete = vi.fn();
    const onClose = vi.fn();
    const setCat = vi.fn();
    const setDesc = vi.fn();

    const attImg = {
      id: 'att-1',
      category: 'LAUDO_EXAME' as const,
      fileName: 'laudo.png',
      fileSize: 20480,
      mimeType: 'image/png',
      createdAt: '2026-06-15T10:00:00.000Z',
      description: 'ECG realizado',
      uploadedByUser: { name: 'Dra. Ana' },
    };
    const attPdf = {
      id: 'att-2',
      category: 'APAC_ASSINADA' as const,
      fileName: 'apac.pdf',
      fileSize: 51200,
      mimeType: 'application/pdf',
      createdAt: '2026-06-15T11:00:00.000Z',
    };

    const { rerender } = renderWithProviders(
      <OciAttachmentsSection
        attachments={[]}
        isLocked={false}
        attachmentCategory="LAUDO_EXAME"
        setAttachmentCategory={setCat}
        attachmentDesc=""
        setAttachmentDesc={setDesc}
        uploadingAttachment={false}
        onUploadAttachment={onUpload}
        onViewAttachment={onView}
        onDeleteAttachment={onDelete}
        previewAttachment={null}
        onClosePreview={onClose}
      />,
    );

    expect(screen.getByText(/Nenhum anexo enviado/i)).toBeInTheDocument();

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'APAC_ASSINADA' } });
    expect(setCat).toHaveBeenCalledWith('APAC_ASSINADA');

    fireEvent.change(screen.getByPlaceholderText(/Descrição/i), { target: { value: 'Nota' } });
    expect(setDesc).toHaveBeenCalledWith('Nota');

    // Rerender with attachments and image preview
    rerender(
      <OciAttachmentsSection
        attachments={[attImg as any, attPdf as any]}
        isLocked={false}
        attachmentCategory="LAUDO_EXAME"
        setAttachmentCategory={setCat}
        attachmentDesc=""
        setAttachmentDesc={setDesc}
        uploadingAttachment={false}
        onUploadAttachment={onUpload}
        onViewAttachment={onView}
        onDeleteAttachment={onDelete}
        previewAttachment={{ att: attImg as any, url: 'blob:img' }}
        onClosePreview={onClose}
      />,
    );

    expect(screen.getAllByText('laudo.png').length).toBeGreaterThan(0);
    expect(screen.getByAltText('laudo.png')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Visualizar/i })[0]);
    expect(onView).toHaveBeenCalledWith(attImg, false);

    fireEvent.click(screen.getAllByRole('button', { name: /Baixar/i })[0]);
    expect(onView).toHaveBeenCalledWith(attImg, true);

    fireEvent.click(screen.getAllByTitle('Excluir anexo')[0]);
    expect(onDelete).toHaveBeenCalledWith('att-1');

    // Rerender with PDF preview
    rerender(
      <OciAttachmentsSection
        attachments={[attPdf as any]}
        isLocked={true}
        attachmentCategory="LAUDO_EXAME"
        setAttachmentCategory={setCat}
        attachmentDesc=""
        setAttachmentDesc={setDesc}
        uploadingAttachment={true}
        onUploadAttachment={onUpload}
        onViewAttachment={onView}
        onDeleteAttachment={onDelete}
        previewAttachment={{ att: attPdf as any, url: 'blob:pdf' }}
        onClosePreview={onClose}
      />,
    );

    expect(screen.getByTitle('apac.pdf')).toBeInTheDocument();
  });
});
