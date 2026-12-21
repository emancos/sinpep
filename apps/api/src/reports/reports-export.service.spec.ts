import { ReportsExportService } from './reports-export.service';

describe('ReportsExportService', () => {
  const service = new ReportsExportService();

  it('exports regulation CSV with UTF-8 BOM, semicolon delimiter, and escaped quotes', () => {
    const csv = service.exportRegulationCsv({
      statusCounts: { to_evaluate: 2, waiting_list: 3, scheduled: 4, returned: 1, total: 10, esus_total: 6, sinpep_total: 4 },
      riskBreakdown: [{ risk: 'URGENCIA', count: 2 }],
      bySpecialty: [{ specialty_name: 'Cardio "A"', total_requests: 5, esus_count: 2, sinpep_count: 3 }],
      bySolicitingUnit: [{ ubs_name: 'UBS Centro', total_requests: 4, returned: 1, esus_count: 1, sinpep_count: 3 }],
    });

    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Cardio ""A"""');
    expect(csv).toContain('"Devolvidas: 25%"');
    expect(csv).toContain('"20.0%"');
  });

  it('exports reception attendance, epidemiological, solicitor, unit operational, and doctor production CSVs', () => {
    const att = service.exportReceptionAttendanceCsv({
      date: '2026-05-01',
      attendanceList: [
        { patient_name: 'Ana', patient_cpf: '123', specialty_name: 'Clínica', status: 'ATENDIDO' },
      ],
    });
    expect(att).toContain('"Ana"');
    expect(att).toContain('"2026-05-01"');

    const epi = service.exportEpidemiologicalCsv({
      comorbidities: { hypertensive: 10, diabetic: 5, smoker: 2, oncological: 1, pcd: 3 },
      topCid: [{ code: 'I10', description: 'Hipertensão', count: 10, from_esus: 4, from_sinpep: 6 }],
    });
    expect(epi).toContain('"I10"');

    const sol = service.exportSolicitorCsv({
      statusCounts: { to_evaluate: 1, waiting_list: 2, scheduled: 3, returned: 4 },
      bySpecialty: [{ specialty_name: 'Ortopedia', count: 5 }],
      returnReasons: [{ reason: 'Falta exame', count: 2 }],
    });
    expect(sol).toContain('"Falta exame"');

    const unit = service.exportUnitOperationalCsv({
      productionByDoctor: [{ name: 'Dr. João', crm: '123', crm_state: 'PB', specialty_name: 'Cardio', booked_slots: 10, completed_records: 8 }],
    });
    expect(unit).toContain('"123/PB"');

    const doc = service.exportDoctorProductionCsv({
      monthlyEvolution: [{ month: '2026-01', count: 20 }],
      topCid10: [{ cid10: 'J00', count: 7 }],
    });
    expect(doc).toContain('"2026-01"');
    expect(doc).toContain('"J00"');
  });
});
