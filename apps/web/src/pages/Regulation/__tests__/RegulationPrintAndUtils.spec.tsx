import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, fireEvent } from '@testing-library/react';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';
import { RegulationRequestPrintModal } from '../RegulationRequestPrintModal';
import { RequestDetailsModal } from '../RequestDetailsModal';
import { RequestAnamnesisCard, EMPTY_ANAMNESIS_FORM } from '../components/RequestAnamnesisCard';
import { PatientDetailsVerificationModal } from '../create-request/PatientDetailsVerificationModal';
import { calculateImc, isDiagnosticGroup } from '../create-request/regulationRequestUtils';

vi.mock('../../../hooks/useRegulation', () => ({
  useRegulationRequest: () => ({ data: null }),
  useResendReturnedRequest: () => ({ mutateAsync: vi.fn().mockResolvedValue({}), isPending: false }),
}));

vi.mock('../../../hooks/useSchedules', () => ({
  useAvailableSlots: () => ({ data: [{ id: 'slot-1', date: '2026-07-10', time: '08:00' }], isLoading: false }),
  useBookSlot: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock('../../../hooks/useMunicipalityBranding', () => ({
  useMunicipalityBranding: () => ({
    branding: {
      fullName: 'Prefeitura Municipal de São Bento',
      department: 'Secretaria Municipal de Saúde',
      coatOfArmsUrl: '/brasao.png',
    },
  }),
}));

vi.mock('sonner', () => ({
  toast: { info: vi.fn(), error: vi.fn(), success: vi.fn() },
}));

describe('RegulationRequestPrintModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.print = vi.fn();
    window.open = vi.fn();
  });

  it('renders scheduled request print layout, triggers print and WhatsApp', () => {
    const onClose = vi.fn();
    const request: any = {
      id: 'req-1',
      protocolNumber: 'REG-2026-0055',
      status: 'AGENDADA',
      priority: 'URGENCIA',
      type: 'CONSULTA',
      cid10: 'I10',
      clinicalJustification: 'Paciente hipertenso refratário.',
      confirmationToken: 'SB-9J2K-78XY',
      scheduledDate: '2026-07-20',
      scheduledTime: '09:30',
      createdAt: '2026-06-15T10:00:00.000Z',
      patient: {
        name: 'MARIA SILVA',
        cpf: '12345678901',
        cns: '700000000000001',
        birthDate: '1980-05-15',
        gender: 'F',
        motherName: 'JOSEFA SILVA',
        phones: [{ phoneNumber: '83999990000', isWhatsapp: true }],
      },
      procedure: { code: '0301010072', name: 'CONSULTA CARDIOLOGIA', preparationInstructions: 'Trazer exames' },
      requestingHealthCenter: { name: 'UBS Central', cnes: '1234567' },
      executingHealthCenter: { name: 'Policlínica Municipal', address: 'Rua Central, 100' },
      attendingDoctor: { name: 'Dr. Roberto', crm: '12345-PB' },
    };

    renderWithProviders(
      <RegulationRequestPrintModal isOpen={true} onClose={onClose} request={request} />,
    );

    expect(screen.getByText('COMPROVANTE DE AGENDAMENTO')).toBeInTheDocument();
    expect(screen.getByText('MARIA SILVA')).toBeInTheDocument();
    expect(screen.getAllByText(/SB-9J2K-78XY/).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Imprimir Ficha/i }));
    expect(window.print).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /Enviar WhatsApp/i }));
    expect(window.open).toHaveBeenCalled();

    fireEvent.click(screen.getByTitle('Fechar Visualização'));
    expect(onClose).toHaveBeenCalled();
  });

  it('renders pending request print layout and returns null when closed', () => {
    const { rerender } = renderWithProviders(
      <RegulationRequestPrintModal
        isOpen={true}
        onClose={vi.fn()}
        request={{
          id: 'req-2',
          protocolNumber: 'REG-2026-0056',
          status: 'PENDENTE_REGULACAO',
          priority: 'ELETIVO',
          type: 'EXAME',
          createdAt: '2026-06-15T10:00:00.000Z',
          patient: { name: 'JOÃO SANTOS', gender: 'M', birthDate: '1990-12-25' },
          specialty: { name: 'Ortopedia' },
          groupProcedures: [{ name: 'RX JOELHO', code: '0204040090' }],
        } as any}
      />,
    );

    expect(screen.getByText('FICHA DE SOLICITAÇÃO')).toBeInTheDocument();
    expect(screen.getByText('JOÃO SANTOS')).toBeInTheDocument();

    rerender(<RegulationRequestPrintModal isOpen={false} onClose={vi.fn()} request={null} />);
    expect(screen.queryByText('JOÃO SANTOS')).not.toBeInTheDocument();
  });
});

describe('RequestAnamnesisCard', () => {
  it('renders editable and locked modes and updates fields on change', () => {
    const onChange = vi.fn();
    const { rerender } = renderWithProviders(
      <RequestAnamnesisCard
        values={{ ...EMPTY_ANAMNESIS_FORM, isOncological: true, isPcd: true }}
        onChange={onChange}
        editable={true}
        showLockBadge={true}
      />,
    );

    expect(screen.getByText('Liberado para correção')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Hipertenso(a)'));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ isHypertensive: true }));

    fireEvent.change(screen.getByPlaceholderText('Ex: 120x80 mmHg'), { target: { value: '130x80' } });
    fireEvent.change(screen.getByPlaceholderText('Descreva alergias conhecidas'), { target: { value: 'Dipirona' } });
    fireEvent.change(screen.getByPlaceholderText('Comorbidades adicionais'), { target: { value: 'Asma' } });
    fireEvent.change(screen.getByPlaceholderText('Estágio'), { target: { value: 'II' } });
    fireEvent.change(screen.getByPlaceholderText('Detalhes da condição'), { target: { value: 'Motora' } });
    fireEvent.change(screen.getByPlaceholderText(/Losartana/i), { target: { value: 'Losartana, AAS' } });
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({ continuousMedications: ['Losartana', 'AAS'] }),
    );

    rerender(
      <RequestAnamnesisCard
        values={EMPTY_ANAMNESIS_FORM}
        editable={false}
        showLockBadge={true}
      />,
    );
    expect(screen.getByText('Bloqueado')).toBeInTheDocument();
  });
});

describe('PatientDetailsVerificationModal', () => {
  it('displays patient verification details and closes', () => {
    const onClose = vi.fn();
    renderWithProviders(
      <PatientDetailsVerificationModal
        patient={{
          name: 'MARIA SILVA',
          cpf: '12345678901',
          cns: '700000000000001',
          birthDate: '1985-03-20',
          gender: 'F',
          address: 'Rua das Flores, 50',
          healthCenter: { name: 'UBS Central' },
          phones: [{ phoneNumber: '83999991111', isWhatsapp: true }],
        }}
        onClose={onClose}
      />,
    );

    expect(screen.getByText('Ficha Cadastral do Paciente')).toBeInTheDocument();
    expect(screen.getByText('MARIA SILVA')).toBeInTheDocument();
    expect(screen.getByText('WhatsApp')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Conferência Concluída/i }));
    expect(onClose).toHaveBeenCalled();
  });
});

describe('regulationRequestUtils', () => {
  it('calculates IMC across all classification ranges and invalid inputs', () => {
    expect(calculateImc('50', '1.75')?.label).toBe('Abaixo do peso');
    expect(calculateImc('68', '1.75')?.label).toBe('Peso normal');
    expect(calculateImc('82', '1.75')?.label).toBe('Sobrepeso');
    expect(calculateImc('105', '1.75')?.label).toBe('Obesidade');
    expect(calculateImc('0', '1.75')).toBeNull();
    expect(calculateImc('', '')).toBeNull();
  });

  it('classifies diagnostic groups vs non-diagnostic groups', () => {
    expect(isDiagnosticGroup('DIAGNÓSTICO POR TOMOGRAFIA')).toBe(true);
    expect(isDiagnosticGroup('EXAMES LABORATORIAIS')).toBe(true);
    expect(isDiagnosticGroup('ULTRASSONOGRAFIA')).toBe(true);
    expect(isDiagnosticGroup('CIRURGIA GERAL')).toBe(false);
    expect(isDiagnosticGroup('QUIMIOTERAPIA')).toBe(false);
    expect(isDiagnosticGroup('ATENDIMENTO CLÍNICO')).toBe(false);
  });
});

describe('RequestDetailsModal', () => {
  it('renders audit history, scheduled info, opens print and book slot modals', () => {
    setTestAuth({ permissions: ['admin:access'] });
    const onClose = vi.fn();
    const request: any = {
      id: 'req-99',
      protocolNumber: 'REG-2026-0099',
      status: 'PENDENTE_AGENDAMENTO',
      priority: 'PRIORITARIO',
      type: 'CONSULTA',
      cid10: 'I10',
      clinicalJustification: 'Justificativa clínica completa',
      clinicalHistory: 'Histórico prévio detalhado',
      createdAt: '2026-06-15T10:00:00.000Z',
      patient: { name: 'JOSÉ DETAILS', cpf: '12345678901', cns: '700000000000001' },
      procedure: { id: 'p-1', code: '0301010072', name: 'CONSULTA CARDIO', requiresRegulation: true },
      requestingHealthCenter: { name: 'UBS Central' },
      statusHistory: [
        {
          id: 'h-1',
          newStatus: 'PENDENTE_AGENDAMENTO',
          justification: 'ALTERAÇÃO DE PROCEDIMENTO: ajustado pelo regulador',
          createdAt: '2026-06-16T10:00:00.000Z',
          actionByUser: { name: 'Dr. Regulador' },
        },
        {
          id: 'h-2',
          newStatus: 'PENDENTE_REGULACAO',
          justification: 'Solicitação aberta',
          createdAt: '2026-06-15T10:00:00.000Z',
          actionByUser: { name: 'Enf. Ana' },
        },
      ],
    };

    renderWithProviders(
      <RequestDetailsModal isOpen={true} onClose={onClose} request={request} />,
    );

    expect(screen.getByText('JOSÉ DETAILS')).toBeInTheDocument();
    expect(screen.getByText('Histórico prévio detalhado')).toBeInTheDocument();
    expect(screen.getByText('Alteração de Procedimento')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Imprimir Ficha/i }));
    expect(screen.getByText('Ficha de Solicitação de Regulação')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Agendar Vaga na Escala/i }));
    expect(screen.getByText('Agendar Paciente na Escala')).toBeInTheDocument();
  });
});
