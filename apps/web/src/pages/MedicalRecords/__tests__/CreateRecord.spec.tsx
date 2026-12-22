import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import api from '../../../services/api';
import { CreateRecord } from '../CreateRecord';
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
  default: {
    get: vi.fn(),
  },
}));

vi.mock('browser-image-compression', () => ({
  default: vi.fn().mockResolvedValue(new Blob(['compressed'], { type: 'image/png' })),
}));

const mockUsePatient = vi.fn();
vi.mock('../../../hooks/usePatients', () => ({
  usePatient: (...args: any[]) => mockUsePatient(...args),
}));

const mockCreateRecordMutate = vi.fn();
vi.mock('../../../hooks/useMedicalRecords', () => ({
  useCreateMedicalRecord: () => ({ mutate: mockCreateRecordMutate, isPending: false }),
  useMedicalRecords: () => ({
    data: {
      data: [
        {
          id: 'prev-1',
          recordDate: '2026-03-01T10:00:00Z',
          doctor: { name: 'Dr. Anterior' },
          cid10: 'I10',
          observation: 'Consulta anterior',
          medications: [{ name: 'Atenolol 25mg', dosage: '1 cp/dia' }],
        },
      ],
    },
    isLoading: false,
  }),
}));

vi.mock('../../../hooks/useDoctors', () => ({
  useDoctors: () => ({
    data: {
      data: [
        { id: 'doc-1', userId: 'u-doc-1', name: 'Dr. Roberto', crm: '12345', crmState: 'PE', cns: '700111' },
      ],
    },
  }),
}));

vi.mock('../../../services/oci', () => ({
  ociService: {
    getActiveForPatient: vi.fn().mockResolvedValue([
      {
        id: 'oci-1',
        protocolNumber: 'OCI-2026-001',
        executionScope: 'MUNICIPAL',
        definition: { formattedCode: '09.01.01', name: 'OCI Cardiologia' },
        sla: { daysRemaining: 12 },
      },
    ]),
  },
}));

vi.mock('../../../components/PrescriptionPrintModal', () => ({
  PrescriptionPrintModal: ({ isOpen }: any) => (isOpen ? <div data-testid="print-modal" /> : null),
}));
vi.mock('../../../components/MedicalCertificateModal', () => ({
  MedicalCertificateModal: ({ isOpen }: any) => (isOpen ? <div data-testid="cert-modal" /> : null),
}));
vi.mock('../../../components/MedicalReportModal', () => ({
  MedicalReportModal: ({ isOpen }: any) => (isOpen ? <div data-testid="report-modal" /> : null),
}));
vi.mock('../../../components/ApacReportModal', () => ({
  ApacReportModal: ({ isOpen }: any) => (isOpen ? <div data-testid="apac-modal" /> : null),
}));

const samplePatient = {
  id: 'pat-1',
  name: 'Maria Oliveira',
  birthDate: '1975-06-10',
  cns: '700123456789001',
  healthCenter: { name: 'UBS Central', cnes: '2606712' },
  patientAnamnesis: {
    isHypertensive: true,
    isDiabetic: false,
    isSmoker: false,
    otherDiseases: '',
    isOncological: false,
    oncologicalStage: '',
    allergies: 'Dipirona',
    isPcd: false,
    pcdDescription: '',
    continuousMedications: ['Losartana 50mg'],
    bloodPressure: '130/80',
    glycemia: '92',
    weight: '68kg',
    height: '1.65m',
  },
};

describe('CreateRecord', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    setTestAuth({ permissions: ['admin:access', 'medical-records:write'] });
    mockUsePatient.mockReturnValue({ data: samplePatient });
    (api.get as any).mockImplementation((url: string) => {
      if (url.includes('/cid10/search')) {
        return Promise.resolve({
          data: [{ id: '1', code: 'I10', description: 'Hipertensão essencial' }],
        });
      }
      if (url.includes('/procedures')) {
        return Promise.resolve({
          data: { data: [{ id: 'p-1', code: '0202010295', name: 'DOSAGEM DE GLICOSE' }] },
        });
      }
      if (url.includes('/medications/search')) {
        return Promise.resolve({ data: [] });
      }
      return Promise.resolve({ data: [] });
    });
  });

  const renderCreateRecord = () =>
    renderWithProviders(
      <Routes>
        <Route path="/medical-records/:id/new" element={<CreateRecord />} />
      </Routes>,
      { routerProps: { initialEntries: ['/medical-records/pat-1/new'] } },
    );

  it('shows loader while patient is not yet loaded', () => {
    mockUsePatient.mockReturnValueOnce({ data: undefined });
    renderCreateRecord();
    expect(document.querySelector('.animate-spin')).toBeInTheDocument();
  });

  it('completes full 3-step medical record creation flow including CID, meds, exams, return, attachments, and submit', async () => {
    const user = userEvent.setup({ delay: null });
    mockCreateRecordMutate.mockImplementation((_args, opts) => opts?.onSuccess?.());

    const { container } = renderCreateRecord();

    expect(screen.getByText('Novo Atendimento')).toBeInTheDocument();
    expect(screen.getByText('ALERGIA: Dipirona')).toBeInTheDocument();

    // Open clinical history drawer and repeat prescription
    await user.click(screen.getByRole('button', { name: /histórico clínico/i }));
    await user.click(screen.getByRole('button', { name: /repetir prescrição/i }));
    expect(mockToast.success).toHaveBeenCalledWith(expect.stringContaining('1 medicamento(s) copiado(s)'));

    // Step 1: Confirm anamnesis and proceed to Step 2
    await user.click(screen.getByLabelText('Confirmo verbalmente os dados acima'));
    await user.click(screen.getByRole('button', { name: /avançar para atendimento/i }));

    // Step 2: Try advancing without doctor -> validation error
    await user.click(screen.getByRole('button', { name: /avançar para revisão/i }));
    expect(mockToast.error).toHaveBeenCalledWith('Selecione o médico responsável pelo atendimento.');

    // Select doctor
    const selects = container.querySelectorAll('select');
    fireEvent.change(selects[0], { target: { value: 'u-doc-1' } });

    // Fill clinical observation
    fireEvent.change(screen.getByPlaceholderText(/descreva a anamnese atual/i), {
      target: { value: 'Paciente estável, mantendo medicação.' },
    });

    // Search and add CID via modal
    const cidInput = screen.getAllByPlaceholderText(/digite o código exato ou busque na lupa/i)[0];
    const cidSearchBtn = cidInput.parentElement?.querySelector('button') as HTMLButtonElement;
    await user.click(cidSearchBtn);

    await waitFor(() => {
      expect(screen.getByText('I10')).toBeInTheDocument();
    });
    await user.click(screen.getByText('I10'));
    expect(screen.getByText('I10 - Hipertensão essencial')).toBeInTheDocument();

    // Fill medication justification (since 1 med was repeated from drawer)
    fireEvent.change(screen.getByPlaceholderText('Justifique o uso...'), {
      target: { value: 'Uso contínuo para PA' },
    });

    // Search and add Procedure via modal
    const procInput = screen.getAllByPlaceholderText(/digite o código exato ou busque na lupa/i)[1];
    const procSearchBtn = procInput.parentElement?.querySelector('button') as HTMLButtonElement;
    await user.click(procSearchBtn);

    await waitFor(() => {
      expect(screen.getByText('0202010295')).toBeInTheDocument();
    });
    await user.click(screen.getByText('0202010295'));
    fireEvent.change(screen.getByPlaceholderText('Justifique a solicitação...'), {
      target: { value: 'Controle glicêmico' },
    });

    // Schedule return
    await user.click(screen.getByLabelText('Sim'));
    fireEvent.change(screen.getByPlaceholderText('Ex: 15'), { target: { value: '30' } });

    // Upload a PDF and an image attachment
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const pdfFile = new File(['%PDF'], 'receita.pdf', { type: 'application/pdf' });
    const imgFile = new File(['img'], 'exame.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [pdfFile, imgFile] } });

    await waitFor(() => {
      expect(screen.getByText('receita.pdf')).toBeInTheDocument();
      expect(screen.getByText('exame.png')).toBeInTheDocument();
    });

    // Advance to Step 3 Review
    await user.click(screen.getByRole('button', { name: /avançar para revisão/i }));
    expect(screen.getByText('Revisão Final do Atendimento')).toBeInTheDocument();

    // Open document modals from Step 3
    await user.click(screen.getByRole('button', { name: /emitir documentos/i }));
    await user.click(screen.getByText('Prescrição Médica'));
    expect(screen.getByTestId('print-modal')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /emitir documentos/i }));
    await user.click(screen.getByText(/atestado médico/i));
    expect(screen.getByTestId('cert-modal')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /emitir documentos/i }));
    await user.click(screen.getByText(/relatório médico/i));
    expect(screen.getByTestId('report-modal')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /emitir documentos/i }));
    await user.click(screen.getByText(/apac/i));
    expect(screen.getByTestId('apac-modal')).toBeInTheDocument();

    // Submit form
    await user.click(screen.getByRole('button', { name: /salvar atendimento/i }));

    await waitFor(() => {
      expect(mockCreateRecordMutate).toHaveBeenCalledWith(
        expect.objectContaining({ patientId: 'pat-1', formData: expect.any(FormData) }),
        expect.any(Object),
      );
      expect(mockToast.success).toHaveBeenCalledWith('Atendimento salvo com sucesso!');
      expect(mockNavigate).toHaveBeenCalledWith('/medical-records/pat-1');
    });
  }, 20000);

  it('restores and clears localStorage draft', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      'sinpep_record_draft_pat-1',
      JSON.stringify({
        observation: 'Rascunho salvo anteriormente',
        selectedCids: ['I10 - Hipertensão'],
        medications: [],
        requestedExams: [],
        savedAt: '09:30:00',
      }),
    );

    renderCreateRecord();

    await waitFor(() => {
      expect(mockToast.info).toHaveBeenCalledWith(expect.stringContaining('Rascunho anterior'));
      expect(screen.getByText('Rascunho salvo às 09:30:00')).toBeInTheDocument();
    });

    await user.click(screen.getByTitle('Descartar rascunho local'));
    expect(localStorage.getItem('sinpep_record_draft_pat-1')).toBeNull();
    expect(mockToast.info).toHaveBeenCalledWith('Rascunho local removido.');
  });

  it('validates required fields in Step 2 and supports removing items & submit error', async () => {
    const user = userEvent.setup();
    mockCreateRecordMutate.mockImplementation((_args, opts) =>
      opts?.onError?.({ response: { data: { message: 'Erro no servidor' } } }),
    );
    const { container } = renderCreateRecord();

    await user.click(screen.getByLabelText('Confirmo verbalmente os dados acima'));
    await user.click(screen.getByRole('button', { name: /avançar para atendimento/i }));

    // Select doctor, try advancing without observation
    const selects = container.querySelectorAll('select');
    fireEvent.change(selects[0], { target: { value: 'u-doc-1' } });
    await user.click(screen.getByRole('button', { name: /avançar para revisão/i }));
    expect(mockToast.error).toHaveBeenCalledWith('O prontuário precisa de uma observação clínica.');

    // Fill observation, try advancing without CID
    await user.type(screen.getByPlaceholderText(/descreva a anamnese atual/i), 'Evolução teste');
    await user.click(screen.getByRole('button', { name: /avançar para revisão/i }));
    expect(mockToast.error).toHaveBeenCalledWith('O CID Primário é obrigatório.');

    // Add CID via modal then remove it, then re-add
    const cidInput = screen.getAllByPlaceholderText(/digite o código exato ou busque na lupa/i)[0];
    await user.click(cidInput.parentElement?.querySelector('button') as HTMLButtonElement);
    await waitFor(() => expect(screen.getByText('I10')).toBeInTheDocument());
    await user.click(screen.getByText('I10'));
    await user.click(screen.getByTitle('Remover CID Primário'));
    expect(screen.queryByText('I10 - Hipertensão essencial')).not.toBeInTheDocument();

    await user.click(cidInput.parentElement?.querySelector('button') as HTMLButtonElement);
    await waitFor(() => expect(screen.getByText('I10')).toBeInTheDocument());
    await user.click(screen.getByText('I10'));

    // Add med without justification -> error
    await user.click(screen.getByRole('button', { name: /adicionar/i }));
    await user.type(screen.getByPlaceholderText(/nome do medicamento/i), 'Paracetamol');
    await user.click(screen.getByRole('button', { name: /avançar para revisão/i }));
    expect(mockToast.error).toHaveBeenCalledWith('A justificativa da prescrição médica é obrigatória.');
    await user.click(screen.getByTitle('Remover medicamento'));

    // Enable return without value -> error
    await user.click(screen.getByLabelText('Sim'));
    await user.click(screen.getByRole('button', { name: /avançar para revisão/i }));
    expect(mockToast.error).toHaveBeenCalledWith('O tempo de retorno é obrigatório quando solicitado.');
    await user.click(screen.getByLabelText('Não'));

    // Advance and trigger submit error
    await user.click(screen.getByRole('button', { name: /avançar para revisão/i }));
    await user.click(screen.getByRole('button', { name: /salvar atendimento/i }));
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Erro no servidor');
    });
  });
});
