import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';
import { OciEpisodeDetailPage } from '../OciEpisodeDetailPage';
import { ScheduleOciItemModal } from '../ScheduleOciItemModal';
import { ociService } from '../../../services/oci';

vi.mock('../../../services/oci', () => ({
  formatOciStatus: (s: string) => s.replace(/_/g, ' '),
  ociService: {
    getEpisodeById: vi.fn(),
    listDefinitions: vi.fn(),
    deleteEpisode: vi.fn(),
    assignEpisodeApacNumber: vi.fn(),
    addEpisodeAuthorization: vi.fn(),
    deleteEpisodeAuthorization: vi.fn(),
    uploadEpisodeAttachment: vi.fn(),
    fetchEpisodeAttachmentBlob: vi.fn(),
    deleteEpisodeAttachment: vi.fn(),
    authorizeEpisode: vi.fn(),
    updateEpisodeItem: vi.fn(),
    recordItemAbsence: vi.fn(),
    billEpisodeApac: vi.fn(),
    concludeEpisode: vi.fn(),
    listAvailableSlots: vi.fn(),
    scheduleEpisodeItem: vi.fn(),
  },
}));

vi.mock('../../../components/OciPrint/OciApacPrintModal', () => ({
  OciApacPrintModal: ({ isOpen }: any) => (isOpen ? <div>Modal Print APAC</div> : null),
}));
vi.mock('../../../components/OciPrint/OciCounterReferralPrintModal', () => ({
  OciCounterReferralPrintModal: ({ isOpen }: any) => (isOpen ? <div>Modal Print CR</div> : null),
}));
vi.mock('../../../components/OciPrint/OciRequestPrintModal', () => ({
  OciRequestPrintModal: ({ isOpen }: any) => (isOpen ? <div>Modal Print REQ</div> : null),
}));
vi.mock('../../../components/OciPrint/OciItineraryPrintModal', () => ({
  OciItineraryPrintModal: ({ isOpen }: any) => (isOpen ? <div>Modal Print ITINERARY</div> : null),
}));

const makeDetailedEpisode = (overrides: Record<string, any> = {}) => ({
  id: 'ep-1',
  protocolNumber: 'OCI-2026-0001',
  status: 'EM_EXECUCAO',
  executionScope: 'MUNICIPAL',
  cid10Primary: 'I10',
  cid10Secondary: 'E11',
  clinicalHypothesis: 'Hipertensão refratária',
  clinicalJustification: 'Paciente refratário.',
  apacNumber: '',
  sisregKey: 'SIS-100',
  externalExecutingUnitName: 'Policlínica',
  externalExecutingUnitCnes: '1234567',
  slaDeadlineDate: '2026-08-20',
  sla: { semaphore: 'VERDE', daysRemaining: 20, daysElapsed: 10 },
  patient: { id: 'pat-1', name: 'MARIA SILVA', cpf: '12345678901' },
  requestingHealthCenter: { id: 'hc-1', name: 'UBS Central' },
  definition: {
    id: 'def-1',
    formattedCode: '09.02.01.002-6',
    name: 'OCI AVALIAÇÃO CARDIOLÓGICA',
    specialtyArea: 'CARDIOLOGIA',
    slaDays: 60,
  },
  apacAudit: {
    hasValidCpf: true,
    allMandatoryDone: true,
    mandatoryPendingCount: 0,
    hasApacNumber: true,
    readyForBilling: true,
  },
  items: [
    {
      id: 'item-1',
      sigtapCode: '0301010072',
      procedureName: 'CONSULTA CARDIO',
      category: 'CONSULTA',
      isMandatory: true,
      status: 'AGENDADO',
      scheduledDate: '2026-07-10',
      scheduledTime: '09:00',
      executingUnitName: 'Policlínica',
      preparationNotes: 'Trazer exames',
    },
    {
      id: 'item-2',
      sigtapCode: '0211020036',
      procedureName: 'ELETROCARDIOGRAMA',
      category: 'EXAME',
      isMandatory: true,
      status: 'REALIZADO',
      performedAt: '2026-07-05',
      resultSummary: 'Ritmo sinusal',
    },
  ],
  authorizations: [
    {
      id: 'auth-1',
      procedureLabel: 'ECG Externo',
      sisregKey: 'SIS-999',
      apacNumber: '252670087705-1',
      startCompetency: '202607',
      endCompetency: '202608',
      executingUnitName: 'Clínica Externa',
      executingUnitCnes: '7654321',
      notes: 'Obs teste',
    },
  ],
  attachments: [
    {
      id: 'att-1',
      category: 'LAUDO_EXAME',
      fileName: 'laudo.pdf',
      fileSize: 12000,
      mimeType: 'application/pdf',
      createdAt: '2026-07-01T10:00:00.000Z',
    },
  ],
  ...overrides,
});

describe('OciEpisodeDetailPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setTestAuth({ permissions: ['admin:access'] });
    window.confirm = vi.fn().mockReturnValue(true);
    window.prompt = vi.fn().mockReturnValue('Paciente não compareceu');
    URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-url');
    URL.revokeObjectURL = vi.fn();

    const ep = makeDetailedEpisode();
    (ociService.getEpisodeById as any).mockResolvedValue(ep);
    (ociService.listDefinitions as any).mockResolvedValue([
      { id: 'def-2', formattedCode: '09.02.01.003-4', name: 'OCI CARDIO AVANÇADA' },
    ]);
    (ociService.listAvailableSlots as any).mockResolvedValue([]);
    (ociService.assignEpisodeApacNumber as any).mockResolvedValue(
      makeDetailedEpisode({ apacNumber: '252670087701-9' }),
    );
    (ociService.authorizeEpisode as any).mockResolvedValue(
      makeDetailedEpisode({ apacNumber: '252670087701-9', apacStartCompetency: '202607', apacEndCompetency: '202608' }),
    );
    (ociService.addEpisodeAuthorization as any).mockResolvedValue(ep);
    (ociService.deleteEpisodeAuthorization as any).mockResolvedValue(makeDetailedEpisode({ authorizations: [] }));
    (ociService.updateEpisodeItem as any).mockResolvedValue(ep);
    (ociService.recordItemAbsence as any).mockResolvedValue(ep);
    (ociService.billEpisodeApac as any).mockResolvedValue(
      makeDetailedEpisode({ status: 'FATURADA', apacNumber: '252670087701-9', billingCompetency: '202607' }),
    );
    (ociService.concludeEpisode as any).mockResolvedValue(
      makeDetailedEpisode({ status: 'CONCLUIDA', nextEpisode: { protocolNumber: 'OCI-2026-0099' } }),
    );
    (ociService.uploadEpisodeAttachment as any).mockResolvedValue({});
    (ociService.fetchEpisodeAttachmentBlob as any).mockResolvedValue(new Blob(['pdf'], { type: 'application/pdf' }));
    (ociService.deleteEpisodeAttachment as any).mockResolvedValue({});
    (ociService.deleteEpisode as any).mockResolvedValue({});
  });

  it('renders episode details, opens print modals, assigns APAC, toggles item, records absence, and bills APAC', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/oci/:id" element={<OciEpisodeDetailPage />} />
        <Route path="/oci" element={<div>Lista OCIs</div>} />
      </Routes>,
      { routerProps: { initialEntries: ['/oci/ep-1'] } },
    );

    await waitFor(() => {
      expect(screen.getByText('OCI-2026-0001')).toBeInTheDocument();
      expect(screen.getByText('MARIA SILVA')).toBeInTheDocument();
      expect(screen.getByText('CONSULTA CARDIO')).toBeInTheDocument();
    });

    // Open print modals
    fireEvent.click(screen.getByRole('button', { name: /Cartão Itinerário/i }));
    expect(screen.getByText('Modal Print ITINERARY')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Ficha Solicitação/i }));
    expect(screen.getByText('Modal Print REQ')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Laudo APAC/i }));
    expect(screen.getByText('Modal Print APAC')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Contrarreferência' }));
    expect(screen.getByText('Modal Print CR')).toBeInTheDocument();

    // Assign next APAC
    fireEvent.click(screen.getByRole('button', { name: /Atribuir Próximo Nº APAC/i }));
    await waitFor(() => expect(ociService.assignEpisodeApacNumber).toHaveBeenCalledWith('ep-1'));

    // Toggle item status
    fireEvent.click(screen.getByRole('button', { name: /Marcar Realizado/i }));
    await waitFor(() => expect(ociService.updateEpisodeItem).toHaveBeenCalled());

    // Record absence
    fireEvent.click(screen.getByRole('button', { name: /Falta/i }));
    await waitFor(() => expect(ociService.recordItemAbsence).toHaveBeenCalledWith('ep-1', 'item-1', { reason: 'Paciente não compareceu' }));

    // Bill APAC
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Faturamento APAC/i }));
    await waitFor(() => expect(ociService.billEpisodeApac).toHaveBeenCalled());
  });

  it('handles NGR authorization, extra authorization add/delete, conclusion, attachments, and delete episode', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/oci/:id" element={<OciEpisodeDetailPage />} />
        <Route path="/oci" element={<div>Lista OCIs</div>} />
      </Routes>,
      { routerProps: { initialEntries: ['/oci/ep-1'] } },
    );

    await waitFor(() => expect(screen.getByText('OCI-2026-0001')).toBeInTheDocument());

    // Principal authorization
    fireEvent.click(screen.getByRole('button', { name: /Salvar Autorização Principal/i }));
    await waitFor(() => expect(ociService.authorizeEpisode).toHaveBeenCalled());

    // Add extra authorization
    fireEvent.click(screen.getByRole('button', { name: /Adicionar SISREG/i }));
    fireEvent.change(screen.getByPlaceholderText(/Chave \/ Código SISREG \*/i), { target: { value: 'SIS-EXTRA-1' } });
    fireEvent.click(screen.getByRole('button', { name: /Adicionar Autorização/i }));
    await waitFor(() => expect(ociService.addEpisodeAuthorization).toHaveBeenCalled());

    // Delete extra authorization
    fireEvent.click(screen.getByTitle('Remover autorização'));
    await waitFor(() => expect(ociService.deleteEpisodeAuthorization).toHaveBeenCalledWith('ep-1', 'auth-1'));

    // Conclude episode with PROGRESSAO_OCI
    const outcomeSelect = screen.getByDisplayValue('Alta com retorno à Atenção Primária (APS)');
    fireEvent.change(outcomeSelect, { target: { value: 'PROGRESSAO_OCI' } });
    fireEvent.change(screen.getByPlaceholderText(/Orientações para a equipe da UBS/i), {
      target: { value: 'Manter acompanhamento mensal na UBS.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Concluir Episódio/i }));
    await waitFor(() => expect(ociService.concludeEpisode).toHaveBeenCalled());

    // View & delete attachment
    fireEvent.click(screen.getByRole('button', { name: /Visualizar/i }));
    await waitFor(() => expect(ociService.fetchEpisodeAttachmentBlob).toHaveBeenCalledWith('ep-1', 'att-1'));
    fireEvent.click(screen.getByTitle('Excluir anexo'));
    await waitFor(() => expect(ociService.deleteEpisodeAttachment).toHaveBeenCalledWith('ep-1', 'att-1'));

    // Delete episode
    fireEvent.click(screen.getByRole('button', { name: /Excluir OCI/i }));
    await waitFor(() => {
      expect(ociService.deleteEpisode).toHaveBeenCalledWith('ep-1');
      expect(screen.getByText('Lista OCIs')).toBeInTheDocument();
    });
  });
});

describe('ScheduleOciItemModal', () => {
  const mockItem: any = {
    id: 'item-1',
    sigtapCode: '0301010072',
    procedureName: 'CONSULTA CARDIO',
    category: 'CONSULTA',
    status: 'PENDENTE',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (ociService.scheduleEpisodeItem as any).mockResolvedValue({});
  });

  it('loads available slots, selects a slot, searches, and submits in SLOT mode', async () => {
    const onScheduled = vi.fn();
    const onClose = vi.fn();
    (ociService.listAvailableSlots as any).mockResolvedValue([
      {
        id: 'slot-1',
        date: '2026-07-15',
        time: '08:30',
        slotType: 'REGULAR',
        executingUnitName: 'Policlínica Municipal',
        doctorName: 'Dr. Carlos',
        procedureName: 'CONSULTA CARDIO',
      },
    ]);

    renderWithProviders(
      <ScheduleOciItemModal
        isOpen={true}
        onClose={onClose}
        episodeId="ep-1"
        item={mockItem}
        specialtyArea="CARDIOLOGIA"
        onScheduled={onScheduled}
      />,
    );

    await waitFor(() => expect(screen.getByText(/Policlínica Municipal/i)).toBeInTheDocument());

    // Submit without selecting slot -> error
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Agendamento/i }));
    expect(screen.getByText(/Selecione um horário disponível/i)).toBeInTheDocument();

    // Filter slots
    fireEvent.change(screen.getByPlaceholderText(/Filtrar por unidade/i), { target: { value: 'Carlos' } });
    fireEvent.click(screen.getByRole('button', { name: 'Filtrar' }));
    await waitFor(() => expect(ociService.listAvailableSlots).toHaveBeenCalledTimes(2));

    // Select slot and submit
    fireEvent.click(screen.getByText(/Policlínica Municipal/i));
    fireEvent.change(screen.getByPlaceholderText(/Jejum de 8 horas/i), { target: { value: 'Trazer exames' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Agendamento/i }));

    await waitFor(() => {
      expect(ociService.scheduleEpisodeItem).toHaveBeenCalledWith('ep-1', 'item-1', {
        scheduleSlotId: 'slot-1',
        scheduledDate: undefined,
        scheduledTime: undefined,
        executingUnitName: 'Policlínica Municipal',
        preparationNotes: 'Trazer exames',
      });
      expect(onScheduled).toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });
  });

  it('defaults to MANUAL mode when no slots exist, validates date, and submits manually', async () => {
    const onScheduled = vi.fn();
    const onClose = vi.fn();
    (ociService.listAvailableSlots as any).mockResolvedValue([]);

    renderWithProviders(
      <ScheduleOciItemModal
        isOpen={true}
        onClose={onClose}
        episodeId="ep-1"
        item={mockItem}
        defaultUnitName="Hospital Regional"
        onScheduled={onScheduled}
      />,
    );

    await waitFor(() => expect(screen.getByText(/Data do Agendamento \*/i)).toBeInTheDocument());

    // Missing date error
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Agendamento/i }));
    expect(screen.getByText(/Informe a data do agendamento/i)).toBeInTheDocument();

    // Fill date and submit
    const dateInput = document.querySelector('input[type="date"]') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: '2026-07-22' } });
    fireEvent.click(screen.getByRole('button', { name: /Confirmar Agendamento/i }));

    await waitFor(() => {
      expect(ociService.scheduleEpisodeItem).toHaveBeenCalledWith(
        'ep-1',
        'item-1',
        expect.objectContaining({
          scheduledDate: '2026-07-22',
          executingUnitName: 'Hospital Regional',
        }),
      );
      expect(onScheduled).toHaveBeenCalled();
    });
  });
});
