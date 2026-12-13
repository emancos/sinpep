import { BpaService } from './bpa.service';

describe('BpaService Anti-Glosa OCI Rule', () => {
  it('should exclude medical records linked to an OCI episode from BPA-I and count them in summary', async () => {
    const mockRows = [
      {
        record_id: 'rec-normal',
        record_date: '2026-12-10T10:00:00.000Z',
        cid10: 'I10',
        is_oci: false,
        oci_episode_id: null,
        patient_id: 'p1',
        patient_name: 'PACIENTE NORMAL',
        patient_cpf: '12345678901',
        patient_cns: '700000000000001',
        patient_birth_date: '1980-05-10T00:00:00.000Z',
        patient_gender: 'Masculino',
        patient_address: 'RUA A, 10',
        doctor_name: 'DR TESTE',
        doctor_cns: '700000000000002',
        doctor_cbo: '225125',
        hc_id: 'hc1',
        hc_cnes: '2345678',
        hc_name: 'UBS CENTRO',
      },
      {
        record_id: 'rec-oci',
        record_date: '2026-12-11T10:00:00.000Z',
        cid10: 'I10',
        is_oci: true,
        oci_episode_id: 'ep-oci-123',
        patient_id: 'p2',
        patient_name: 'PACIENTE OCI APAC',
        patient_cpf: '98765432100',
        patient_cns: '700000000000003',
        patient_birth_date: '1970-05-10T00:00:00.000Z',
        patient_gender: 'Feminino',
        patient_address: 'RUA B, 20',
        doctor_name: 'DR CARDIO',
        doctor_cns: '700000000000002',
        doctor_cbo: '225120',
        hc_id: 'hc1',
        hc_cnes: '2345678',
        hc_name: 'POLICLINICA',
      },
    ];

    const db: any = {
      select: jest.fn(() => ({
        from: jest.fn(() => Promise.resolve([])),
      })),
      execute: jest.fn(() => Promise.resolve({ rows: mockRows })),
    };

    const service = new BpaService(db);
    const result = await service.getRecords(
      { activeProfileName: 'Administrador', permissions: ['admin:access'] },
      '2026-12',
    );

    expect(result.total).toBe(1);
    expect(result.records).toHaveLength(1);
    expect(result.records[0].id).toBe('rec-normal');
    expect(result.summary.excludedOciRecords).toBe(1);
  });
});
