import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { BpaService } from './bpa.service';

describe('BpaService', () => {
  const adminUser = {
    id: 'admin-1',
    activeProfileName: 'Administrador',
    permissions: ['admin:access'],
  };

  const coordinatorUser = {
    id: 'coord-1',
    activeProfileName: 'Coordenador de Unidade',
    healthCenterId: 'hc-coord',
    permissions: ['bpa:access'],
  };

  const makeMockDb = () => ({
    select: jest.fn(),
    insert: jest.fn(),
    delete: jest.fn(),
    execute: jest.fn(),
    query: {
      bpaBatches: {
        findMany: jest.fn(),
        findFirst: jest.fn(),
      },
    },
  });

  describe('Anti-Glosa OCI Rule & getRecords', () => {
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
      const result = await service.getRecords(adminUser, '2026-12');

      expect(result.total).toBe(1);
      expect(result.records).toHaveLength(1);
      expect(result.records[0].id).toBe('rec-normal');
      expect(result.summary.excludedOciRecords).toBe(1);
    });

    it('should throw ForbiddenException for unauthorized profile or coordinator without healthCenterId', async () => {
      const db: any = makeMockDb();
      const service = new BpaService(db);

      await expect(
        service.getRecords({ activeProfileName: 'Recepcionista', permissions: [] }, '2026-12'),
      ).rejects.toThrow(ForbiddenException);

      await expect(
        service.getRecords({ activeProfileName: 'Coordenador de Unidade', permissions: [] }, '2026-12'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw Error for invalid competencia format', async () => {
      const db: any = makeMockDb();
      const service = new BpaService(db);

      await expect(service.getRecords(adminUser, '12/2026')).rejects.toThrow(
        'Formato de competência inválido',
      );
    });

    it('should deduplicate rows, apply CBO override rules, compute fallbacks, and support CNS patientIdType', async () => {
      const mockRows = [
        {
          record_id: 'rec-1',
          record_date: '2026-03-10T10:00:00.000Z',
          cid10: '',
          oci_episode_id: null,
          patient_name: 'MARIA',
          patient_cpf: '',
          patient_cns: '700000000000099',
          patient_birth_date: '2000-05-15T00:00:00.000Z', // birthday after March -> age 25
          patient_gender: 'Feminino',
          patient_address: '',
          hc_logradouro: 'AV PRINCIPAL',
          doctor_name: '',
          doctor_cns: '',
          doctor_cpf: '11122233344',
          health_center_id: 'hc-1',
          sched_procedure_code: '0301010072',
          sched_procedure_name: 'CONSULTA MEDICA',
        },
        // duplicate record_id -> skipped
        {
          record_id: 'rec-1',
          record_date: '2026-03-10T10:00:00.000Z',
        },
        // row without birth date and short proc code
        {
          record_id: 'rec-2',
          record_date: '2026-03-12T10:00:00.000Z',
          cid10: 'J00',
          patient_cpf: '123.456.789-01',
          patient_cns: '',
          patient_birth_date: null,
          patient_gender: 'M',
          sched_procedure_code: '123',
        },
      ];

      const db: any = makeMockDb();
      db.select.mockReturnValueOnce({
        from: jest.fn().mockResolvedValue([
          { procedureCode: '0301010072', healthCenterId: 'hc-1', cboOverride: '225199' },
        ]),
      });
      db.execute.mockResolvedValueOnce(mockRows); // Array fallback branch

      const service = new BpaService(db);
      const res = await service.getRecords(adminUser, '2026-03', 'hc-1', 'doc-1', 'CNS');

      expect(res.total).toBe(2);
      expect(res.summary).toMatchObject({
        withCpf: 1,
        withCns: 1,
        withoutCid: 1,
        withoutProc: 1,
        excludedOciRecords: 0,
      });
      expect(res.records[0]).toMatchObject({
        id: 'rec-1',
        cboProfissional: '225199',
        cid: 'R69',
        sexo: 'F',
        idade: '025',
        cpfPaciente: '',
        cnsPaciente: '700000000000099',
        semCpf: true,
      });
      expect(res.records[1]).toMatchObject({
        id: 'rec-2',
        procedimento: '0301010072',
        dataNascimento: '19800101',
        idade: '030',
      });
    });
  });

  describe('exportTxt', () => {
    it('should load unit and branding data and return formatted BPA-I TXT', async () => {
      const db: any = makeMockDb();
      db.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ id: 'hc-1', nuCnpj: '12.345.678/0001-99' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([
              { fullName: 'PREFEITURA TESTE', department: 'SMS TESTE' },
            ]),
          }),
        });

      const service = new BpaService(db);
      const txt = await service.exportTxt(adminUser, '2026-12', 'hc-1', []);
      expect(txt).toContain('01#BPA#202612');
      expect(txt).toContain('PREFEITURA TESTE');
    });

    it('should use default branding when no unitId or active branding exists', async () => {
      const db: any = makeMockDb();
      db.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

      const service = new BpaService(db);
      const txt = await service.exportTxt(adminUser, '2026-12', '', []);
      expect(txt).toContain('PREFEITURA MUNICIPAL DE SOUSA');
    });
  });

  describe('batches CRUD', () => {
    it('should createBatch with SHA-256 hash', async () => {
      const db: any = makeMockDb();
      const inserted: any[] = [];
      db.insert.mockReturnValue({
        values: jest.fn().mockImplementation((v: any) => {
          inserted.push(v);
          return { returning: jest.fn().mockResolvedValue([v]) };
        }),
      });

      const service = new BpaService(db);
      const batch = await service.createBatch(coordinatorUser, {
        competencia: '2026-12',
        unitId: 'ignored-for-coord',
        totalRecords: 5,
        fileContent: 'BPA_CONTENT',
      } as any);

      expect(batch.healthCenterId).toBe('hc-coord');
      expect(batch.sha256Hash).toHaveLength(64);
      expect(inserted[0].createdById).toBe('coord-1');
    });

    it('should listBatches with optional competencia and unitId', async () => {
      const db: any = makeMockDb();
      db.query.bpaBatches.findMany.mockResolvedValueOnce([{ id: 'b-1' }]);

      const service = new BpaService(db);
      const res = await service.listBatches(adminUser, '2026-12', 'hc-1');
      expect(res).toEqual([{ id: 'b-1' }]);
      expect(db.query.bpaBatches.findMany).toHaveBeenCalledTimes(1);
    });

    it('should getBatchById, throw NotFoundException if missing, and ForbiddenException for other unit coordinator', async () => {
      const db: any = makeMockDb();
      const service = new BpaService(db);

      db.query.bpaBatches.findFirst.mockResolvedValueOnce(null);
      await expect(service.getBatchById(adminUser, 'missing')).rejects.toThrow(NotFoundException);

      db.query.bpaBatches.findFirst.mockResolvedValueOnce({
        id: 'b-other',
        healthCenterId: 'hc-other',
      });
      await expect(service.getBatchById(coordinatorUser, 'b-other')).rejects.toThrow(ForbiddenException);

      db.query.bpaBatches.findFirst.mockResolvedValueOnce({
        id: 'b-own',
        healthCenterId: 'hc-coord',
      });
      await expect(service.getBatchById(coordinatorUser, 'b-own')).resolves.toEqual({
        id: 'b-own',
        healthCenterId: 'hc-coord',
      });
    });

    it('should deleteBatch only for admin', async () => {
      const db: any = makeMockDb();
      const service = new BpaService(db);

      await expect(service.deleteBatch(coordinatorUser, 'b-1')).rejects.toThrow(ForbiddenException);

      db.query.bpaBatches.findFirst.mockResolvedValueOnce({
        id: 'b-1',
        healthCenterId: 'hc-1',
      });
      db.delete.mockReturnValueOnce({
        where: jest.fn().mockResolvedValue(undefined),
      });

      const res = await service.deleteBatch(adminUser, 'b-1');
      expect(res).toEqual({ success: true, message: 'Lote oficial excluído com sucesso.' });
    });
  });

  describe('rules & listUnits', () => {
    it('should listRules and createRule', async () => {
      const db: any = makeMockDb();
      db.select.mockReturnValueOnce({
        from: jest.fn().mockResolvedValue([{ id: 'r1' }]),
      });
      db.insert.mockReturnValueOnce({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'r2', procedureCode: '0301010072' }]),
        }),
      });

      const service = new BpaService(db);
      await expect(service.listRules()).resolves.toEqual([{ id: 'r1' }]);
      await expect(
        service.createRule({ procedureCode: '0301010072', cboOverride: '225125' }),
      ).resolves.toEqual({ id: 'r2', procedureCode: '0301010072' });
    });

    it('should listUnits for coordinator (own unit) and admin (all executing units)', async () => {
      const db: any = makeMockDb();
      db.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ id: 'hc-coord', name: 'UBS COORD', cnes: '1111111' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockReturnValue({
              orderBy: jest.fn().mockResolvedValue([{ id: 'hc-1', name: 'POLI', cnes: '2606712' }]),
            }),
          }),
        });

      const service = new BpaService(db);
      await expect(service.listUnits(coordinatorUser)).resolves.toEqual([
        { id: 'hc-coord', name: 'UBS COORD', cnes: '1111111' },
      ]);
      await expect(service.listUnits(adminUser)).resolves.toEqual([
        { id: 'hc-1', name: 'POLI', cnes: '2606712' },
      ]);
    });
  });
});
