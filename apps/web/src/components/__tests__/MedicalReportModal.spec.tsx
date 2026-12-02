import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MedicalReportModal } from '../MedicalReportModal';
import { MedicalDocumentDropdown } from '../MedicalDocumentDropdown';

vi.mock('../../hooks/useMunicipalityBranding', () => ({
  useMunicipalityBranding: () => ({
    branding: {
      fullName: 'PREFEITURA MUNICIPAL MODELO',
      department: 'SECRETARIA MUNICIPAL DE SAÚDE',
      coatOfArmsUrl: '/brasao-teste.png',
    },
  }),
}));

describe('Relatório Médico (MedicalDocumentDropdown & MedicalReportModal com Editor Avançado)', () => {
  const mockPatient = {
    name: 'Paciente Fictício Previdência',
    cpf: '111.222.333-44',
    cns: '700000000000001',
  };

  const mockRecord = {
    recordDate: '2026-12-02T14:00:00.000Z',
    observation: 'Paciente com quadro crônico limitante em acompanhamento contínuo.',
    selectedCids: ['M54.5 - Dor lombar baixa'],
    medications: [{ name: 'Medicamento Fictício 50mg', dosage: '1x ao dia' }],
    executingUnitName: 'Policlínica Municipal Fictícia',
    executingUnitCnes: '2606712',
    doctor: { name: 'Dr. Teste Fictício', crm: '12345', crmState: 'PB' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('deve listar "Relatório Médico" no MedicalDocumentDropdown e acionar o callback', async () => {
    const onSelectMedicalReport = vi.fn();
    const user = userEvent.setup();

    render(
      <MedicalDocumentDropdown
        onSelectPrescription={vi.fn()}
        onSelectCertificate={vi.fn()}
        onSelectAttendanceDeclaration={vi.fn()}
        onSelectMedicalReport={onSelectMedicalReport}
      />,
    );

    await user.click(screen.getByRole('button', { name: /emitir documentos/i }));
    await user.click(screen.getByText('Relatório Médico'));

    expect(onSelectMedicalReport).toHaveBeenCalledTimes(1);
  });

  it('deve renderizar o editor avançado com toolbar, blocos clínicos, texto padrão de aposentadoria e sanitização XSS', async () => {
    const user = userEvent.setup();

    render(
      <MedicalReportModal
        isOpen={true}
        onClose={vi.fn()}
        patient={mockPatient}
        record={mockRecord}
      />,
    );

    // Brasão institucional e cabeçalho da entidade presentes
    const coatOfArms = screen.getByAltText('Brasão Oficial');
    expect(coatOfArms).toBeInTheDocument();
    expect(coatOfArms).toHaveAttribute('src', '/brasao-teste.png');
    expect(screen.getByText('PREFEITURA MUNICIPAL MODELO')).toBeInTheDocument();

    // Toolbar avançada presente
    expect(screen.getByRole('toolbar', { name: /ferramentas de formatação/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /negrito/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /lista com marcadores/i })).toBeInTheDocument();

    const editor = screen.getByRole('textbox', { name: /conteúdo do relatório/i });
    expect(editor.textContent).toContain('aposentadoria / benefício previdenciário');
    expect(editor.textContent).toContain('Paciente Fictício Previdência');
    expect(editor.textContent).toContain('M54.5 - Dor lombar baixa');

    // Inserção de bloco clínico rápido reflete no documento A4
    await user.click(screen.getByRole('button', { name: /\+ limitação laboral/i }));
    expect(screen.getByTestId('medical-report-preview-body')).toHaveTextContent(
      /limitação funcional significativa/i,
    );

    // Edição livre com conteúdo malicioso deve ser sanitizada (sem tag <script>)
    editor.innerHTML = '<p><strong>Laudo editado</strong> pelo médico.</p><script>alert(1)</script>';
    fireEvent.input(editor);

    const preview = screen.getByTestId('medical-report-preview-body');
    expect(preview).toHaveTextContent('Laudo editado pelo médico.');
    expect(preview.innerHTML).not.toContain('<script>');

    // Desmarcar "Incluir CID-10" recarrega o modelo sem CID
    await user.click(screen.getByLabelText(/incluir cid-10/i));
    expect(screen.getByTestId('medical-report-preview-body').textContent).not.toContain(
      'M54.5 - Dor lombar baixa',
    );
  });
});
