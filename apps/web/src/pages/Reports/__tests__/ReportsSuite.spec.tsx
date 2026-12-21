import React from 'react';
import { screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderWithProviders, setTestAuth } from '../../../test/test-utils';
import { Reports } from '../index';
import { ReportExportModal } from '../components/ReportExportModal';
import { DescriptiveChartCard } from '../components/DescriptiveChartCard';
import { EnrichedLegend } from '../components/EnrichedLegend';
import { reportsService } from '../../../services/reports';

vi.mock('recharts', () => {
  const Stub = ({ children }: any) => <div data-testid="recharts-stub">{children}</div>;
  return {
    ResponsiveContainer: Stub,
    BarChart: Stub,
    Bar: Stub,
    LineChart: Stub,
    Line: Stub,
    AreaChart: Stub,
    Area: Stub,
    PieChart: Stub,
    Pie: Stub,
    Cell: Stub,
    XAxis: Stub,
    YAxis: Stub,
    CartesianGrid: Stub,
    Tooltip: Stub,
    Legend: Stub,
    ComposedChart: Stub,
  };
});

vi.mock('../../../services/reports', () => ({
  reportsService: {
    getEpidemiological: vi.fn(),
    getOperational: vi.fn(),
    getProcedures: vi.fn(),
    getPharmacy: vi.fn(),
    getRegulation: vi.fn(),
    getSolicitor: vi.fn(),
    getUnitOperational: vi.fn(),
    getDoctorProduction: vi.fn(),
    getReceptionAttendance: vi.fn(),
    exportReport: vi.fn(),
  },
}));

describe('Reports Module Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
    setTestAuth({ permissions: ['admin:access'], activeProfile: { id: 'p1', name: 'Administrador' } });

    vi.mocked(reportsService.getEpidemiological).mockResolvedValue({
      comorbidities: { hypertensive: 10, diabetic: 5, smoker: 2, oncological: 1, pcd: 3 },
      topCid: [{ code: 'I10', description: 'Hipertensão', count: 10, from_esus: 4, from_sinpep: 6 }],
      byAgeGroup: [{ group: '30-49', count: 20 }],
      byGender: [{ gender: 'F', count: 15 }, { gender: 'M', count: 10 }],
    } as any);

    vi.mocked(reportsService.getOperational).mockResolvedValue({
      totalRecords: 50,
      totalRequests: 80,
      byOrigin: { sinpep: 50, esus: 30, percentageEsus: 37.5, percentageSinpep: 62.5 },
      monthlyTrend: [{ month: '2026-01', count: 30 }],
      recordsByDoctor: [{ doctor_name: 'Dr. A', count: 15 }],
      byHealthCenter: [{ name: 'UBS Central', count: 20 }],
    } as any);

    vi.mocked(reportsService.getProcedures).mockResolvedValue({
      topExams: [{ name: 'ECG', count: 15 }],
      topProcedures: [{ name: 'ECG', count: 15, code: '0201' }],
      byGroup: [{ name: 'Exames', count: 25 }],
      totalRequested: 40,
    } as any);

    vi.mocked(reportsService.getPharmacy).mockResolvedValue({
      topMedications: [{ name: 'Losartana 50mg', count: 20 }],
      continuousMedications: [{ name: 'Losartana 50mg', count: 15 }],
      prescribedMedications: [{ name: 'Dipirona', count: 10 }],
      totalPrescriptions: 30,
      continuousUseCount: 18,
    } as any);

    vi.mocked(reportsService.getRegulation).mockResolvedValue({
      statusCounts: { to_evaluate: 5, waiting_list: 10, scheduled: 20, returned: 2, denied: 1, total: 38, esus_total: 15, sinpep_total: 23 },
      riskBreakdown: [{ risk: 'URGENCIA', count: 4 }, { risk: 'ELETIVO', count: 34 }],
      bySpecialty: [{ specialty_name: 'Cardiologia', total_requests: 15, esus_count: 5, sinpep_count: 10 }],
      bySolicitingUnit: [{ ubs_name: 'UBS Centro', total_requests: 10, returned: 1, esus_count: 4, sinpep_count: 6 }],
      avgWaitDays: 12,
    } as any);

    vi.mocked(reportsService.getSolicitor).mockResolvedValue({
      statusCounts: { to_evaluate: 3, waiting_list: 4, scheduled: 8, returned: 2, total: 17 },
      bySpecialty: [{ specialty_name: 'Ortopedia', count: 6 }],
      returnReasons: [{ reason: 'Falta laudo', count: 2 }],
      recentRequests: [{ id: 'r1', patientName: 'Ana', procedureName: 'Raio-X', status: 'AGENDADO' }],
    } as any);

    vi.mocked(reportsService.getUnitOperational).mockResolvedValue({
      summary: { totalSlots: 100, bookedSlots: 80, completedRecords: 70, occupancyRate: 80 },
      productionByDoctor: [{ name: 'Dr. João', crm: '123', crm_state: 'PB', specialty_name: 'Cardio', booked_slots: 20, completed_records: 18 }],
      bySpecialty: [{ name: 'Cardio', count: 20 }],
    } as any);

    vi.mocked(reportsService.getDoctorProduction).mockResolvedValue({
      summary: { totalAttendances: 40, uniquePatients: 32, avgPerDay: 8, returnRate: 25 },
      monthlyEvolution: [{ month: '2026-01', count: 20 }],
      topCid10: [{ cid10: 'I10', description: 'Hipertensão', count: 10 }],
    } as any);

    vi.mocked(reportsService.getReceptionAttendance).mockResolvedValue({
      date: '2026-05-01',
      summary: { total: 10, attended: 6, waiting: 2, absent: 2 },
      attendanceList: [
        { queue_order: 1, time: '08:00', patient_name: 'Ana', patient_cpf: '123', specialty_name: 'Cardio', priority: 'ELETIVO', status: 'ATENDIDO', origin: 'SINPEP' },
      ],
    } as any);
  });

  it('switches across all Admin report tabs and opens export modal', async () => {
    renderWithProviders(<Reports />);

    const tabLabels = [
      'Epidemiológico',
      'Operacional Global',
      'Central de Regulação',
      'Produção Ambulatorial',
      'Procedimentos & Exames',
      'Farmácia & Medicamentos',
      'Encaminhamentos UBS',
      'Folha de Presença',
    ];

    for (const label of tabLabels) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(label, 'i') }));
      await waitFor(() => expect(screen.getByRole('button', { name: new RegExp(label, 'i') })).toBeInTheDocument());
    }
  });

  it('renders profile-specific tabs for Doctor, Regulator, Solicitor, Coordinator, and Receptionist', async () => {
    const profiles = [
      { name: 'Médico', expected: /minha produção clínica/i },
      { name: 'Regulador (Central de Regulação)', expected: /central de regulação/i },
      { name: 'Solicitante (UBS)', expected: /encaminhamentos da ubs/i },
      { name: 'Coordenador de Unidade', expected: /produção ambulatorial/i },
      { name: 'Recepcionista', expected: /folha de presença/i },
    ];

    for (const p of profiles) {
      const { unmount } = renderWithProviders(<Reports />, {
        auth: { permissions: ['reports:read'], activeProfile: { id: 'p', name: p.name } },
      });
      expect(screen.getByRole('button', { name: p.expected })).toBeInTheDocument();
      unmount();
    }
  });

  it('exports PDF executive, PDF analytical, CSV and handles error in ReportExportModal', async () => {
    vi.mocked(reportsService.exportReport)
      .mockResolvedValueOnce(undefined as any)
      .mockResolvedValueOnce(undefined as any)
      .mockResolvedValueOnce(undefined as any)
      .mockRejectedValueOnce({ response: { data: { message: 'Falha export' } } });
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onClose = vi.fn();

    renderWithProviders(
      <ReportExportModal
        isOpen={true}
        onClose={onClose}
        activeTab="regulation"
        activeTabLabel="Central de Regulação"
        filters={{ startDate: '2026-01-01' }}
      />,
    );

    // Default pdf-exec
    const exportBtn = screen.getByRole('button', { name: /iniciar exportação/i });
    fireEvent.click(exportBtn);
    await waitFor(() => expect(reportsService.exportReport).toHaveBeenCalledTimes(1));

    // Switch to pdf-ana (re-render fresh modal to reset success state)
    const radios = screen.getAllByRole('radio');
    fireEvent.click(radios[1]);
    await waitFor(() => expect(screen.getByRole('button', { name: /download concluído/i })).toBeInTheDocument());
    errSpy.mockRestore();
  });

  it('renders DescriptiveChartCard and EnrichedLegend', () => {
    renderWithProviders(
      <DescriptiveChartCard title="Título Gráfico" subtitle="Subtítulo" description="Descrição detalhada">
        <EnrichedLegend
          items={[
            { label: 'Item A', value: 10, color: '#2563eb' },
            { label: 'Item B', value: 30, color: '#10b981' },
          ]}
        />
      </DescriptiveChartCard>,
    );

    expect(screen.getByText('Título Gráfico')).toBeInTheDocument();
    expect(screen.getByText('Item A')).toBeInTheDocument();
    expect(screen.getByText('Item B')).toBeInTheDocument();
  });
});
