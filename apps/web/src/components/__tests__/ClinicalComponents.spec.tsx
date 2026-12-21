import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MedicalDocumentDropdown } from '../MedicalDocumentDropdown';
import { RichTextEditor } from '../RichTextEditor';
import { SisregFichaModal } from '../SisregFichaModal';
import { useSisregFicha } from '../../hooks/useRequests';

vi.mock('../../hooks/useRequests', () => ({
  useSisregFicha: vi.fn(),
}));

describe('Clinical Components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('MedicalDocumentDropdown', () => {
    it('toggles dropdown, invokes all document callbacks, and closes on outside click', () => {
      const onSelectPrescription = vi.fn();
      const onSelectCertificate = vi.fn();
      const onSelectAttendanceDeclaration = vi.fn();
      const onSelectMedicalReport = vi.fn();
      const onSelectApacReport = vi.fn();

      render(
        <div>
          <span data-testid="outside">Outside</span>
          <MedicalDocumentDropdown
            onSelectPrescription={onSelectPrescription}
            onSelectCertificate={onSelectCertificate}
            onSelectAttendanceDeclaration={onSelectAttendanceDeclaration}
            onSelectMedicalReport={onSelectMedicalReport}
            onSelectApacReport={onSelectApacReport}
            label="Documentos"
            align="left"
          />
        </div>,
      );

      const trigger = screen.getByRole('button', { name: /Documentos/i });
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByText('Documentos Disponíveis')).not.toBeInTheDocument();

      // Open and select Prescription
      fireEvent.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      fireEvent.click(screen.getByText('Prescrição Médica'));
      expect(onSelectPrescription).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Documentos Disponíveis')).not.toBeInTheDocument();

      // Open and select Certificate
      fireEvent.click(trigger);
      fireEvent.click(screen.getByText('Atestado Médico'));
      expect(onSelectCertificate).toHaveBeenCalledTimes(1);

      // Open and select Attendance Declaration
      fireEvent.click(trigger);
      fireEvent.click(screen.getByText('Declaração de Comparecimento'));
      expect(onSelectAttendanceDeclaration).toHaveBeenCalledTimes(1);

      // Open and select Medical Report
      fireEvent.click(trigger);
      fireEvent.click(screen.getByText('Relatório Médico'));
      expect(onSelectMedicalReport).toHaveBeenCalledTimes(1);

      // Open and select APAC Report
      fireEvent.click(trigger);
      fireEvent.click(screen.getByText('Laudo APAC'));
      expect(onSelectApacReport).toHaveBeenCalledTimes(1);

      // Open and click outside closes menu
      fireEvent.click(trigger);
      expect(screen.getByText('Documentos Disponíveis')).toBeInTheDocument();
      fireEvent.mouseDown(screen.getByTestId('outside'));
      expect(screen.queryByText('Documentos Disponíveis')).not.toBeInTheDocument();
    });

    it('hides optional MedicalReport and ApacReport items when callbacks are omitted', () => {
      render(
        <MedicalDocumentDropdown
          onSelectPrescription={vi.fn()}
          onSelectCertificate={vi.fn()}
          onSelectAttendanceDeclaration={vi.fn()}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: /Emitir Documentos/i }));
      expect(screen.getByText('Prescrição Médica')).toBeInTheDocument();
      expect(screen.queryByText('Relatório Médico')).not.toBeInTheDocument();
      expect(screen.queryByText('Laudo APAC')).not.toBeInTheDocument();
    });
  });

  describe('RichTextEditor', () => {
    it('renders initial HTML, counts words, syncs external updates, and runs toolbar commands', () => {
      const onChange = vi.fn();
      const execCommandMock = vi.fn().mockReturnValue(true);
      document.execCommand = execCommandMock;

      const { rerender } = render(
        <RichTextEditor
          id="report-editor"
          value="<p>Paciente</p>"
          onChange={onChange}
          ariaLabel="Relatório Clínico"
        />,
      );

      const editor = screen.getByRole('textbox', { name: 'Relatório Clínico' });
      expect(editor.innerHTML).toBe('<p>Paciente</p>');
      expect(screen.getByText('1 palavra')).toBeInTheDocument();

      // Toolbar button click executes command and emits sanitized HTML
      fireEvent.click(screen.getByRole('button', { name: 'Negrito (Ctrl+B)' }));
      expect(execCommandMock).toHaveBeenCalledWith('bold', false, undefined);
      expect(onChange).toHaveBeenCalled();

      // Heading button with commandValue
      fireEvent.click(screen.getByRole('button', { name: 'Título de Seção' }));
      expect(execCommandMock).toHaveBeenCalledWith('formatBlock', false, 'H3');

      // External value change updates innerHTML and plural word count
      rerender(
        <RichTextEditor
          id="report-editor"
          value="<p>Paciente estável em acompanhamento</p>"
          onChange={onChange}
          ariaLabel="Relatório Clínico"
        />,
      );
      expect(editor.innerHTML).toBe('<p>Paciente estável em acompanhamento</p>');
      expect(screen.getByText('4 palavras')).toBeInTheDocument();

      // Input event emits sanitized output (strips script tags)
      editor.innerHTML = '<p>Texto limpo</p><script>alert(1)</script>';
      fireEvent.input(editor);
      expect(onChange).toHaveBeenLastCalledWith('<p>Texto limpo</p>');
    });

    it('inserts clinical snippets using fallback when execCommand returns false', () => {
      const onChange = vi.fn();
      document.execCommand = vi.fn().mockReturnValue(false);

      render(
        <RichTextEditor
          value="<p>Início</p>"
          onChange={onChange}
          snippets={[
            { label: 'Anamnese', html: '<h3>Anamnese</h3><p>Detalhes</p>' },
          ]}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: '+ Anamnese' }));
      expect(onChange).toHaveBeenCalledWith('<p>Início</p><h3>Anamnese</h3><p>Detalhes</p>');
    });
  });

  describe('SisregFichaModal', () => {
    it('returns null when closed', () => {
      vi.mocked(useSisregFicha).mockReturnValue({
        data: undefined,
        isLoading: false,
        isError: false,
      } as any);

      const { container } = render(
        <SisregFichaModal isOpen={false} onClose={vi.fn()} requestCode="123456" />,
      );
      expect(container.firstChild).toBeNull();
    });

    it('renders loading and error states', () => {
      vi.mocked(useSisregFicha).mockReturnValue({
        data: undefined,
        isLoading: true,
        isError: false,
      } as any);

      const { rerender } = render(
        <SisregFichaModal isOpen={true} onClose={vi.fn()} requestCode="123456" />,
      );
      expect(screen.getByText(/Buscando informações oficiais no SISREG/)).toBeInTheDocument();

      vi.mocked(useSisregFicha).mockReturnValue({
        data: undefined,
        isLoading: false,
        isError: true,
      } as any);
      rerender(<SisregFichaModal isOpen={true} onClose={vi.fn()} requestCode="123456" />);
      expect(screen.getByText('Erro ao carregar Ficha')).toBeInTheDocument();
    });

    it('renders full ficha with scheduling, regulatory center mapping, history, and warnings', () => {
      const onClose = vi.fn();
      vi.mocked(useSisregFicha).mockReturnValue({
        isLoading: false,
        isError: false,
        data: {
          patient: {
            name: 'João da Silva',
            cns: '700012345678901',
            birthDate: '10/05/1980',
            gender: 'MASCULINO',
            motherName: 'Maria da Silva',
          },
          request: {
            status: 'SOLICITAÇÃO AUTORIZADA / REGULADOR',
            risk: '<b>VERMELHO - URGENTE</b>',
            requestedProcedures: 'CONSULTA EM CARDIOLOGIA',
            cid: 'I10',
            initialDiagnosis: 'HIPERTENSÃO ARTERIAL',
            requesterName: 'Dr. Carlos',
            requestedVacancy: '1ª VEZ',
            regulatoryCenter: '250750',
          },
          scheduling: {
            location: 'HOSPITAL UNIVERSITÁRIO',
            professional: 'Dra. Beatriz',
            date: '25/12/2026',
            time: '08:30',
            instructions: 'Levar exames anteriores e documento com foto.',
          },
          history: [
            {
              authorRole: 'Regulador:',
              authorName: 'Dr. Regulador',
              date: '20/12/2026',
              time: '14:00',
              status: 'DEVOLVIDA',
              noteTitle: 'Justificativa',
              noteContent: 'Favor anexar ECG.',
            },
            {
              authorRole: 'Solicitante:',
              authorName: 'Enf. Ana',
              date: '21/12/2026',
              time: '09:15',
              status: 'PENDENTE',
              noteTitle: 'Reenvio',
              noteContent: 'ECG anexado.',
            },
          ],
          warnings: ['Paciente deve chegar 30 minutos antes.'],
        },
      } as any);

      render(<SisregFichaModal isOpen={true} onClose={onClose} requestCode="998877" />);

      expect(screen.getByText('Solicitação: #998877')).toBeInTheDocument();
      expect(screen.getByText('VERMELHO - URGENTE')).toBeInTheDocument();
      expect(screen.getByText('João da Silva')).toBeInTheDocument();
      expect(screen.getByText('JOAO PESSOA')).toBeInTheDocument();
      expect(screen.getByText('Dados do Agendamento')).toBeInTheDocument();
      expect(screen.getByText('HOSPITAL UNIVERSITÁRIO')).toBeInTheDocument();
      expect(screen.getByText('Dra. Beatriz')).toBeInTheDocument();
      expect(screen.getByText('Histórico de Observações')).toBeInTheDocument();
      expect(screen.getByText('Favor anexar ECG.')).toBeInTheDocument();
      expect(screen.getByText('Avisos do Município')).toBeInTheDocument();
      expect(screen.getByText('Paciente deve chegar 30 minutos antes.')).toBeInTheDocument();

      // Close modal button
      fireEvent.click(screen.getByRole('button'));
      expect(onClose).toHaveBeenCalledTimes(1);
    });
  });
});
