import { BadRequestException } from '@nestjs/common';
import { OCI_CATALOG_35, formatSemanticOciProcedureName } from './oci-catalog.data';
import {
  OciService,
  calculateAgeYears,
  calculatePmaeIndicators,
  canManageApacNumber,
  computeEndCompetency,
  computeSlaInfo,
  doesSlotMatchOciProcedure,
  isEpisodeLocked,
  parseApacRangeTxt,
} from './oci.service';

describe('OCI Catalog & Pure Helpers', () => {
  it('should contain all 35 official OCIs across 6 specialties with 3 municipal OCIs for São Bento', () => {
    expect(OCI_CATALOG_35).toHaveLength(35);

    const specialties = new Set(OCI_CATALOG_35.map((c) => c.specialtyArea));
    expect(specialties.size).toBe(6);

    const municipalCodes = OCI_CATALOG_35.filter(
      (c) => c.defaultExecutionScope === 'MUNICIPAL',
    ).map((c) => c.sigtapCode);

    expect(municipalCodes.sort()).toEqual([
      '0902010018',
      '0902010026',
      '0903010011',
    ]);
  });

  it('should compute APAC 2-competency validity including year rollover', () => {
    expect(computeEndCompetency('2026-05', 2)).toBe('2026-06');
    expect(computeEndCompetency('2026-12', 2)).toBe('2027-01');
    expect(() => computeEndCompetency('202612', 2)).toThrow(BadRequestException);
  });

  it('should compute SLA semaphore correctly (VERDE, AMARELO, VERMELHO)', () => {
    const now = new Date('2026-12-12T12:00:00Z');

    const green = computeSlaInfo('2026-12-01T12:00:00Z', '2027-01-30', 60, 'EM_EXECUCAO', now);
    expect(green.semaphore).toBe('VERDE');

    const yellow = computeSlaInfo('2026-10-20T12:00:00Z', '2026-12-19', 60, 'AGUARDANDO_EXAMES', now);
    expect(yellow.semaphore).toBe('AMARELO');

    const red = computeSlaInfo('2026-10-01T12:00:00Z', '2026-12-01', 60, 'AGUARDANDO_EXAMES', now);
    expect(red.semaphore).toBe('VERMELHO');

    const concluded = computeSlaInfo('2026-10-01T12:00:00Z', '2026-12-01', 60, 'CONCLUIDA', now);
    expect(concluded.semaphore).toBe('VERDE');
  });

  it('should calculate patient age accurately', () => {
    const ref = new Date('2026-12-12T00:00:00Z');
    expect(calculateAgeYears('2008-12-11T00:00:00Z', ref)).toBe(18);
    expect(calculateAgeYears('2008-12-13T00:00:00Z', ref)).toBe(17);
  });

  it('should format generic specialized consultation names semantically by OCI specialty', () => {
    expect(
      formatSemanticOciProcedureName(
        'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA',
        'ORTOPEDIA',
        'CONSULTA',
      ),
    ).toBe('CONSULTA EM ORTOPEDIA');
    expect(
      formatSemanticOciProcedureName(
        'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA',
        'CARDIOLOGIA',
        'CONSULTA',
      ),
    ).toBe('CONSULTA EM CARDIOLOGIA');
    expect(
      formatSemanticOciProcedureName(
        'TELECONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA',
        'ORTOPEDIA',
        'TELECONSULTA',
      ),
    ).toBe('TELECONSULTA EM ORTOPEDIA');
    expect(
      formatSemanticOciProcedureName('ELETROCARDIOGRAMA', 'CARDIOLOGIA', 'EXAME'),
    ).toBe('ELETROCARDIOGRAMA');
  });

  it('should strictly filter schedule slots by OCI specialty for consultations and exclude unrelated specialties', () => {
    expect(
      doesSlotMatchOciProcedure(
        { procedureName: 'CONSULTA EM DERMATOLOGIA', doctorSpecialtyNames: ['DERMATOLOGIA'] },
        { specialtyArea: 'ORTOPEDIA', procedureName: 'CONSULTA EM ORTOPEDIA', category: 'CONSULTA' },
      ),
    ).toBe(false);

    expect(
      doesSlotMatchOciProcedure(
        { procedureName: 'CONSULTA EM ORTOPEDIA', doctorSpecialtyNames: ['ORTOPEDIA E TRAUMATOLOGIA'] },
        { specialtyArea: 'ORTOPEDIA', procedureName: 'CONSULTA EM ORTOPEDIA', category: 'CONSULTA' },
      ),
    ).toBe(true);

    expect(
      doesSlotMatchOciProcedure(
        { procedureCode: '0204060125', procedureName: 'RADIOGRAFIA DE JOELHO' },
        {
          specialtyArea: 'ORTOPEDIA',
          procedureCode: '0204060125',
          procedureName: 'RADIOGRAFIA COMPATÍVEL COM O CID',
          category: 'EXAME',
        },
      ),
    ).toBe(true);
  });

  it('should compute the 4 official SES/PB PMAE indicators and target thresholds accurately', () => {
    const ok = calculatePmaeIndicators({
      totalRequested: 100,
      totalScheduled: 90,
      totalAbsences: 10,
      totalCompleted: 45,
      totalParPlanned: 50,
      totalOfferedSlots: 85,
    });
    expect(ok.schedulingRate.value).toBe(90);
    expect(ok.schedulingRate.isWithinTarget).toBe(true); // > 85%
    expect(ok.absenteeismRate.value).toBe(10); // 10 / (90 + 10)
    expect(ok.absenteeismRate.isWithinTarget).toBe(true); // < 20%
    expect(ok.overloadRate.value).toBe(5.9); // (90 - 85) / 85
    expect(ok.overloadRate.isWithinTarget).toBe(true); // < 20%
    expect(ok.parAchievementRate.value).toBe(90); // 45 / 50
    expect(ok.parAchievementRate.isWithinTarget).toBe(true); // > 85%

    const alert = calculatePmaeIndicators({
      totalRequested: 100,
      totalScheduled: 60,
      totalAbsences: 20,
      totalCompleted: 20,
      totalParPlanned: 50,
      totalOfferedSlots: 40,
    });
    expect(alert.schedulingRate.isWithinTarget).toBe(false); // 60% < 85%
    expect(alert.absenteeismRate.isWithinTarget).toBe(false); // 25% >= 20%
    expect(alert.overloadRate.isWithinTarget).toBe(false); // 50% >= 20%
    expect(alert.parAchievementRate.isWithinTarget).toBe(false); // 40% < 85%
  });
});

describe('OciService Business Rules', () => {
  const createMockDb = (selectResponses: any[][]) => {
    let callIdx = 0;
    const makeChain = () => {
      const response = selectResponses[callIdx++] ?? [];
      const chain: any = {
        from: jest.fn(() => chain),
        where: jest.fn(() => chain),
        limit: jest.fn(() => Promise.resolve(response)),
        orderBy: jest.fn(() => Promise.resolve(response)),
        then: (resolve: any) => resolve(response),
      };
      return chain;
    };

    const updateChain: any = {
      set: jest.fn(() => updateChain),
      where: jest.fn(() => Promise.resolve([])),
    };

    return {
      select: jest.fn(() => makeChain()),
      insert: jest.fn(() => ({ values: jest.fn(() => Promise.resolve([])) })),
      update: jest.fn(() => updateChain),
    };
  };

  it('should block OCI creation when patient has no valid CPF (Res. CIB-PB 266/2024)', async () => {
    const db = createMockDb([
      [{ id: 'def-exists' }], // ensureCatalogSeeded
      [{ id: 'p1', name: 'Sem CPF', cpf: null, birthDate: '1980-01-01', gender: 'Masculino' }],
    ]);
    const service = new OciService(db as any);

    await expect(
      service.createEpisode({ id: 'u1', healthCenterId: 'hc1' }, {
        patientId: 'p1',
        ociDefinitionId: 'def1',
        cid10Primary: 'I10',
        clinicalHypothesis: 'HAS refratária',
        clinicalJustification: 'Duas medidas elevadas em dias distintos.',
      }),
    ).rejects.toThrow(/CPF válido do paciente é obrigatório/i);
  });

  it('should block OCI creation when patient is outside age range', async () => {
    const db = createMockDb([
      [{ id: 'def-exists' }],
      [{ id: 'p1', name: 'Menor', cpf: '12345678901', birthDate: '2015-01-01', gender: 'Masculino' }],
      [{ id: 'def1', name: 'OCI AVALIAÇÃO CARDIOLÓGICA', minAge: 18, maxAge: 130, genderAllowed: 'AMBOS' }],
    ]);
    const service = new OciService(db as any);

    await expect(
      service.createEpisode({ id: 'u1', healthCenterId: 'hc1' }, {
        patientId: 'p1',
        ociDefinitionId: 'def1',
        cid10Primary: 'I10',
        clinicalHypothesis: 'Avaliação',
        clinicalJustification: 'Justificativa clínica detalhada.',
      }),
    ).rejects.toThrow(/fora da faixa etária permitida/i);
  });

  it('should block OCI creation when patient gender is incompatible (Ginecologia)', async () => {
    const db = createMockDb([
      [{ id: 'def-exists' }],
      [{ id: 'p1', name: 'João', cpf: '12345678901', birthDate: '1985-01-01', gender: 'Masculino' }],
      [{ id: 'def-gin', name: 'OCI GIN1', minAge: 0, maxAge: 130, genderAllowed: 'F' }],
    ]);
    const service = new OciService(db as any);

    await expect(
      service.createEpisode({ id: 'u1', healthCenterId: 'hc1' }, {
        patientId: 'p1',
        ociDefinitionId: 'def-gin',
        cid10Primary: 'N92',
        clinicalHypothesis: 'Avaliação',
        clinicalJustification: 'Justificativa clínica detalhada.',
      }),
    ).rejects.toThrow(/restrita a pacientes do sexo Feminino/i);
  });

  it('should block concluding a MUNICIPAL OCI when mandatory procedures are pending', async () => {
    const db = createMockDb([
      [{ id: 'ep1', executionScope: 'MUNICIPAL', apacNumber: '2526200014891', cid10Primary: 'I10' }],
      [
        { id: 'it1', procedureName: 'CONSULTA MÉDICA', isMandatory: true, status: 'REALIZADO' },
        { id: 'it2', procedureName: 'ELETROCARDIOGRAMA', isMandatory: true, status: 'PENDENTE' },
      ],
    ]);
    const service = new OciService(db as any);

    await expect(
      service.concludeEpisode({ id: 'u1' }, 'ep1', {
        outcomeType: 'ALTA_APS',
        counterReferralOrientations: 'Retorno à UBS com medicações ajustadas.',
      }),
    ).rejects.toThrow(/procedimentos obrigatórios pendentes: ELETROCARDIOGRAMA/i);
  });

  it('should block direct Kanban transition to FATURADA without APAC audit', async () => {
    const db = createMockDb([
      [{ id: 'ep1', status: 'PRONTA_FATURAMENTO' }],
    ]);
    const service = new OciService(db as any);

    await expect(
      service.transitionEpisodeStatus('ep1', { status: 'FATURADA' }),
    ).rejects.toThrow(/Auditoria & Fechamento APAC/i);
  });

  it('should block APAC billing for REGIONAL_EXTERNA OCI episodes', async () => {
    const db = createMockDb([
      [{ id: 'ep-reg', executionScope: 'REGIONAL_EXTERNA', apacNumber: '123' }],
    ]);
    const service = new OciService(db as any);

    await expect(
      service.billEpisodeApac({ id: 'u1' }, 'ep-reg', {}),
    ).rejects.toThrow(/Apenas OCIs de execução municipal são faturadas/i);
  });

  it('should block APAC billing when mandatory procedures are pending', async () => {
    const db = createMockDb([
      [{ id: 'ep1', patientId: 'p1', executionScope: 'MUNICIPAL', apacNumber: '2526200014891' }],
      [{ id: 'p1', cpf: '04581293410' }],
      [{ id: 'it1', procedureName: 'ELETROCARDIOGRAMA', isMandatory: true, status: 'AGENDADO' }],
    ]);
    const service = new OciService(db as any);

    await expect(
      service.billEpisodeApac({ id: 'u1' }, 'ep1', {}),
    ).rejects.toThrow(/procedimentos obrigatórios pendentes/i);
  });

  it('should reject scheduling an unavailable schedule_slot', async () => {
    const db = createMockDb([
      [{ id: 'ep1', patientId: 'p1', status: 'AUTORIZADA' }],
      [{ id: 'it1', episodeId: 'ep1', scheduleSlotId: null }],
      [{ id: 'slot-1', status: 'AGENDADO', date: '2026-12-20', time: '08:00' }],
    ]);
    const service = new OciService(db as any);

    await expect(
      service.scheduleEpisodeItem({ id: 'u1' }, 'ep1', 'it1', { scheduleSlotId: 'slot-1' }),
    ).rejects.toThrow(/não está mais disponível/i);
  });

  it('should free schedule_slot and increment absenceCount when recording patient absence', async () => {
    const db = createMockDb([
      [{ id: 'it1', episodeId: 'ep1', scheduleSlotId: 'slot-99', absenceCount: 1 }],
    ]);
    const service = new OciService(db as any);
    jest.spyOn(service, 'getEpisodeById').mockResolvedValue({ id: 'ep1', status: 'EM_EXECUCAO' } as any);

    await service.recordItemAbsence('ep1', 'it1', { reason: 'Paciente não compareceu' });

    expect(db.update).toHaveBeenCalledTimes(2);
    expect(service.getEpisodeById).toHaveBeenCalledWith('ep1');
  });

  it('should parse official NUPRO/SES-PB APAC range .txt file accurately', () => {
    const sample = [
      'ESTADO  DA  PARAÍBA',
      'SECRETARIA DA SAÚDE',
      'UNIDADE: PREFEITURA MUNICIPAL DE SÃO BENTO',
      'Nº OFICIO: nº0643/2026/SMSSB',
      'SEQUENCIA DISTRIBUÍDA: APAC ELETIVA PLENO (OCI) - 2026',
      '',
      'faixa de 252670087701 ate 252670087703',
      '252670087701-9',
      '252670087702-0',
      '252670087703-0',
      '252670087702-0', // duplicado ignorado
    ].join('\r\n');

    const parsed = parseApacRangeTxt(sample);
    expect(parsed.unitName).toBe('PREFEITURA MUNICIPAL DE SÃO BENTO');
    expect(parsed.officeNumber).toBe('nº0643/2026/SMSSB');
    expect(parsed.sequenceName).toBe('APAC ELETIVA PLENO (OCI) - 2026');
    expect(parsed.rangeStart).toBe('252670087701');
    expect(parsed.rangeEnd).toBe('252670087703');
    expect(parsed.numbers).toEqual([
      { apacNumber: '252670087701-9', numericSequence: '252670087701' },
      { apacNumber: '252670087702-0', numericSequence: '252670087702' },
      { apacNumber: '252670087703-0', numericSequence: '252670087703' },
    ]);
  });

  it('should enforce APAC number management roles and episode lock states', () => {
    expect(canManageApacNumber({ activeProfileName: 'Administrador' })).toBe(true);
    expect(canManageApacNumber({ activeProfileName: 'Regulador (Central de Regulação)' })).toBe(true);
    expect(canManageApacNumber({ activeProfileName: 'Coordenador de Unidade' })).toBe(true);
    expect(canManageApacNumber({ activeProfileName: 'Solicitante (Unidade de Saúde)' })).toBe(false);
    expect(canManageApacNumber({ activeProfileName: 'Recepcionista' })).toBe(false);
    expect(canManageApacNumber({ activeProfileName: 'Médico' })).toBe(false);

    expect(isEpisodeLocked('FATURADA')).toBe(true);
    expect(isEpisodeLocked('CANCELADA')).toBe(true);
    expect(isEpisodeLocked('EXPIRADA')).toBe(true);
    expect(isEpisodeLocked('SOLICITADA')).toBe(false);
    expect(isEpisodeLocked('AUTORIZADA')).toBe(false);
    expect(isEpisodeLocked('EM_EXECUCAO')).toBe(false);
  });

  it('should block editing a FATURADA or CANCELADA OCI episode', async () => {
    const db = createMockDb([[{ id: 'ep-billed', status: 'FATURADA' }]]);
    const service = new OciService(db as any);

    await expect(
      service.updateEpisode({ id: 'u1', activeProfileName: 'Administrador' }, 'ep-billed', {
        clinicalHypothesis: 'Nova hipótese',
      }),
    ).rejects.toThrow(/não podem ser editados/i);
  });

  it('should block non-authorized profile from changing APAC number', async () => {
    const db = createMockDb([[{ id: 'ep1', status: 'AUTORIZADA', apacNumber: null }]]);
    const service = new OciService(db as any);

    await expect(
      service.assignEpisodeApacNumber(
        { id: 'u2', activeProfileName: 'Recepcionista' },
        'ep1',
        { apacNumber: '252670087701-9' },
      ),
    ).rejects.toThrow(/Apenas Regulador, Coordenador de Unidade ou Administrador/i);
  });

  it('should block non-admin users from deleting an OCI episode', async () => {
    const db = createMockDb([[{ id: 'ep1', status: 'SOLICITADA' }]]);
    const service = new OciService(db as any);

    await expect(
      service.deleteEpisode({ id: 'u2', activeProfileName: 'Regulador (Central de Regulação)' }, 'ep1'),
    ).rejects.toThrow(/Apenas Administradores podem excluir/i);
  });

  it('should block deleting FATURADA or CONCLUIDA OCI episodes even for admins', async () => {
    const dbBilled = createMockDb([[{ id: 'ep-fat', status: 'FATURADA' }]]);
    const serviceBilled = new OciService(dbBilled as any);

    await expect(
      serviceBilled.deleteEpisode({ id: 'u1', activeProfileName: 'Administrador' }, 'ep-fat'),
    ).rejects.toThrow(/faturada ou encerrada/i);

    const dbConcluded = createMockDb([[{ id: 'ep-conc', status: 'CONCLUIDA' }]]);
    const serviceConcluded = new OciService(dbConcluded as any);

    await expect(
      serviceConcluded.deleteEpisode({ id: 'u1', activeProfileName: 'Administrador' }, 'ep-conc'),
    ).rejects.toThrow(/faturada ou encerrada/i);
  });

  it('should rollback Kanban status to AUTORIZADA when all procedures are unmarked back to PENDENTE', async () => {
    const db = createMockDb([
      [{ id: 'ep1', status: 'AGUARDANDO_RETORNO', authorizedAt: '2026-12-14T10:00:00Z', firstConsultationDate: '2026-12-14' }],
      [{ id: 'it1', episodeId: 'ep1', category: 'CONSULTA', status: 'REALIZADO', performedAt: '2026-12-14' }],
      [{ id: 'it1', episodeId: 'ep1', category: 'CONSULTA', status: 'PENDENTE', isMandatory: true }],
    ]);
    const service = new OciService(db as any);
    jest.spyOn(service, 'getEpisodeById').mockResolvedValue({ id: 'ep1', status: 'AUTORIZADA' } as any);

    await service.updateEpisodeItem('ep1', 'it1', { status: 'PENDENTE' });

    const episodeUpdateCall = db.update.mock.results[1].value.set.mock.calls[1][0];
    expect(episodeUpdateCall.status).toBe('AUTORIZADA');
    expect(episodeUpdateCall.firstConsultationDate).toBeNull();
  });
});

describe('OCI Domain Helpers Edge Cases', () => {
  it('should reject invalid competency month in computeEndCompetency', () => {
    expect(() => computeEndCompetency('2026-13', 2)).toThrow(BadRequestException);
    expect(() => computeEndCompetency('2026-00', 2)).toThrow(BadRequestException);
  });

  it('should return 0 for invalid birthDate in calculateAgeYears', () => {
    expect(calculateAgeYears('not-a-date')).toBe(0);
  });

  it('should handle slaDays=0 and 60% ratio threshold in computeSlaInfo', () => {
    const now = new Date('2026-12-20T12:00:00Z');
    const zeroSla = computeSlaInfo('2026-12-01T12:00:00Z', '2027-01-30', 0, 'EM_EXECUCAO', now);
    expect(zeroSla.semaphore).toBe('VERDE');
  });

  it('should match exam slots via keyword expansion and handle fallback categories', () => {
    expect(
      doesSlotMatchOciProcedure(
        { procedureName: 'RAIO X DE TORAX' },
        { category: 'EXAME', procedureName: 'RADIOGRAFIA COMPATIVEL COM CID' },
      ),
    ).toBe(true);

    expect(
      doesSlotMatchOciProcedure(
        { procedureName: 'USG ABDOMEN TOTAL' },
        { category: 'EXAME', procedureName: 'ULTRASSONOGRAFIA ABDOMINAL' },
      ),
    ).toBe(true);

    expect(
      doesSlotMatchOciProcedure(
        { procedureName: 'ECG REPOUSO' },
        { category: 'EXAME', procedureName: 'ELETROCARDIOGRAMA' },
      ),
    ).toBe(true);

    expect(
      doesSlotMatchOciProcedure(
        { procedureName: 'ECO TRANSTORACICO' },
        { category: 'EXAME', procedureName: 'ECOCARDIOGRAFIA' },
      ),
    ).toBe(true);

    expect(
      doesSlotMatchOciProcedure(
        { procedureName: 'TOMO CRANIO' },
        { category: 'EXAME', procedureName: 'TOMOGRAFIA COMPUTADORIZADA' },
      ),
    ).toBe(true);

    expect(
      doesSlotMatchOciProcedure(
        { procedureName: 'RESSON JOELHO' },
        { category: 'EXAME', procedureName: 'RESSONANCIA MAGNETICA' },
      ),
    ).toBe(true);

    expect(
      doesSlotMatchOciProcedure(
        { procedureName: 'HEMOGRAMA COMPLETO' },
        { category: 'EXAME', procedureName: 'RADIOGRAFIA DE JOELHO' },
      ),
    ).toBe(false);

    // Unknown specialty consultation & empty specialty consultation
    expect(
      doesSlotMatchOciProcedure(
        { procedureName: 'CONSULTA EM NEUROLOGIA' },
        { category: 'CONSULTA', specialtyArea: 'NEUROLOGIA' },
      ),
    ).toBe(true);
    expect(
      doesSlotMatchOciProcedure(
        { procedureName: 'CONSULTA GENERICA' },
        { category: 'CONSULTA', specialtyArea: '' },
      ),
    ).toBe(true);

    // Non-consulta/non-exame category fallback
    expect(
      doesSlotMatchOciProcedure(
        { procedureName: 'BIOPSIA' },
        { category: 'PROCEDIMENTO', procedureName: 'BIOPSIA' },
      ),
    ).toBe(true);
  });

  it('should compute PMAE indicators safely when denominators are zero', () => {
    const zero = calculatePmaeIndicators({
      totalRequested: 0,
      totalScheduled: 0,
      totalAbsences: 0,
      totalCompleted: 0,
      totalParPlanned: 0,
      totalOfferedSlots: 0,
    });
    expect(zero.schedulingRate.value).toBe(0);
    expect(zero.schedulingRate.isWithinTarget).toBe(true);
    expect(zero.absenteeismRate.isWithinTarget).toBe(true);
    expect(zero.overloadRate.isWithinTarget).toBe(true);
    expect(zero.parAchievementRate.isWithinTarget).toBe(true);
  });

  it('should infer rangeStart and rangeEnd from parsed numbers when faixa header is absent', () => {
    const parsed = parseApacRangeTxt('252670087701-9\n252670087705-2\ninvalid-line');
    expect(parsed.rangeStart).toBe('252670087701');
    expect(parsed.rangeEnd).toBe('252670087705');
    expect(parsed.numbers).toHaveLength(2);
  });
});

describe('OciService Full Lifecycle & Operations', () => {
  const createRichMockDb = (selectResponses: any[][] = []) => {
    let callIdx = 0;
    const makeSelectChain = () => {
      const response = selectResponses[callIdx++] ?? [];
      const chain: any = {
        from: jest.fn(() => chain),
        where: jest.fn(() => chain),
        limit: jest.fn(() => Promise.resolve(response)),
        orderBy: jest.fn(() => chain),
        then: (resolve: any) => resolve(response),
      };
      return chain;
    };

    const updateChain: any = {
      set: jest.fn(() => updateChain),
      where: jest.fn(() => Promise.resolve([])),
    };

    const insertChain: any = {
      values: jest.fn(() => Promise.resolve([])),
    };

    const deleteChain: any = {
      where: jest.fn(() => Promise.resolve([])),
    };

    return {
      select: jest.fn(() => makeSelectChain()),
      insert: jest.fn(() => insertChain),
      update: jest.fn(() => updateChain),
      delete: jest.fn(() => deleteChain),
      execute: jest.fn(() => Promise.resolve({ rows: [] })),
      _updateChain: updateChain,
      _insertChain: insertChain,
      _deleteChain: deleteChain,
    };
  };

  const adminUser = { id: 'u1', activeProfileName: 'Administrador', healthCenterId: 'hc1' };

  describe('delegation methods', () => {
    it('should delegate to injected sub-services', async () => {
      const db = createRichMockDb();
      const catalog = {
        ensureCatalogSeeded: jest.fn().mockResolvedValue(undefined),
        listDefinitions: jest.fn().mockResolvedValue(['def']),
        updateDefinitionScope: jest.fn().mockResolvedValue({ id: 'd1' }),
      };
      const indicators = {
        listParTargets: jest.fn().mockResolvedValue({ items: [] }),
        upsertParTarget: jest.fn().mockResolvedValue({ id: 't1' }),
        getPmaeIndicators: jest.fn().mockResolvedValue({ competency: '2026-12' }),
      };
      const attachment = {
        uploadEpisodeAttachment: jest.fn().mockResolvedValue({ id: 'att1' }),
        getEpisodeAttachmentFile: jest.fn().mockResolvedValue({ fileName: 'a.pdf' }),
        deleteEpisodeAttachment: jest.fn().mockResolvedValue({ deleted: true }),
      };
      const apacPool = {
        assignEpisodeApacNumber: jest.fn().mockResolvedValue({ episodeId: 'ep1' }),
        importApacRangeTxt: jest.fn().mockResolvedValue({ insertedCount: 2 }),
        listApacNumbers: jest.fn().mockResolvedValue({ items: [] }),
        tryAllocateNextApacNumber: jest.fn().mockResolvedValue('252670087701-9'),
      };

      const service = new OciService(
        db as any,
        undefined,
        catalog as any,
        indicators as any,
        attachment as any,
        apacPool as any,
      );
      jest.spyOn(service, 'getEpisodeById').mockResolvedValue({ id: 'ep1' } as any);

      expect(await service.listDefinitions({})).toEqual(['def']);
      expect(await service.updateDefinitionScope(adminUser, 'd1', { defaultExecutionScope: 'MUNICIPAL' })).toEqual({ id: 'd1' });
      expect(await service.listParTargets('2026-12')).toEqual({ items: [] });
      expect(await service.upsertParTarget(adminUser, {} as any)).toEqual({ id: 't1' });
      expect(await service.getPmaeIndicators({})).toEqual({ competency: '2026-12' });
      expect(await service.uploadEpisodeAttachment(adminUser, 'ep1', {} as any, {})).toEqual({ id: 'att1' });
      expect(await service.getEpisodeAttachmentFile('ep1', 'att1')).toEqual({ fileName: 'a.pdf' });
      expect(await service.deleteEpisodeAttachment(adminUser, 'ep1', 'att1')).toEqual({ deleted: true });
      expect(await service.importApacRangeTxt(adminUser, {} as any)).toEqual({ insertedCount: 2 });
      expect(await service.listApacNumbers(adminUser, {})).toEqual({ items: [] });
      expect(await service.assignEpisodeApacNumber(adminUser, 'ep1', {})).toEqual({ id: 'ep1' });
    });
  });

  describe('createEpisode', () => {
    it('should throw NotFoundException if patient or definition not found', async () => {
      const dbNoPat = createRichMockDb([[{ id: 'def-exists' }], []]);
      const svcNoPat = new OciService(dbNoPat as any);
      await expect(
        svcNoPat.createEpisode(adminUser, {
          patientId: 'p-missing',
          ociDefinitionId: 'def1',
          cid10Primary: 'I10',
          clinicalHypothesis: 'H',
          clinicalJustification: 'J',
        }),
      ).rejects.toThrow(/Paciente não encontrado/i);

      const dbNoDef = createRichMockDb([
        [{ id: 'def-exists' }],
        [{ id: 'p1', cpf: '12345678901', birthDate: '1980-01-01', gender: 'Masculino' }],
        [],
      ]);
      const svcNoDef = new OciService(dbNoDef as any);
      await expect(
        svcNoDef.createEpisode(adminUser, {
          patientId: 'p1',
          ociDefinitionId: 'def-missing',
          cid10Primary: 'I10',
          clinicalHypothesis: 'H',
          clinicalJustification: 'J',
        }),
      ).rejects.toThrow(/Definição de OCI não encontrada/i);
    });

    it('should block male-only OCI for female patient and require requestingHealthCenterId', async () => {
      const dbMaleOnly = createRichMockDb([
        [{ id: 'def-exists' }],
        [{ id: 'p1', cpf: '12345678901', birthDate: '1970-01-01', gender: 'Feminino' }],
        [{ id: 'def-uro', name: 'OCI URO', minAge: 0, maxAge: 130, genderAllowed: 'M' }],
      ]);
      const svc1 = new OciService(dbMaleOnly as any);
      await expect(
        svc1.createEpisode(adminUser, {
          patientId: 'p1',
          ociDefinitionId: 'def-uro',
          cid10Primary: 'N40',
          clinicalHypothesis: 'H',
          clinicalJustification: 'J',
        }),
      ).rejects.toThrow(/sexo Masculino/i);

      const dbNoHc = createRichMockDb([
        [{ id: 'def-exists' }],
        [{ id: 'p1', cpf: '12345678901', birthDate: '1970-01-01', gender: 'Masculino', healthCenterId: null }],
        [{ id: 'def-1', name: 'OCI CARDIO', minAge: 0, maxAge: 130, genderAllowed: 'AMBOS' }],
      ]);
      const svc2 = new OciService(dbNoHc as any);
      await expect(
        svc2.createEpisode({ id: 'u1' }, {
          patientId: 'p1',
          ociDefinitionId: 'def-1',
          cid10Primary: 'I10',
          clinicalHypothesis: 'H',
          clinicalJustification: 'J',
        }),
      ).rejects.toThrow(/Unidade de Saúde Solicitante/i);
    });

    it('should create MUNICIPAL episode with items and auto-allocate APAC number', async () => {
      const db = createRichMockDb([
        [{ id: 'def-exists' }],
        [{ id: 'p1', cpf: '123.456.789-01', birthDate: '1975-05-05', gender: 'Masculino', healthCenterId: 'hc1' }],
        [{ id: 'def-1', name: 'OCI CARDIO', specialtyArea: 'CARDIOLOGIA', defaultExecutionScope: 'MUNICIPAL', slaDays: 60, minAge: 0, maxAge: 130, genderAllowed: 'AMBOS' }],
        [
          { id: 'dp1', sigtapCode: '0301010072', name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true },
          { id: 'dp2', sigtapCode: '0211020036', name: 'ELETROCARDIOGRAMA', category: 'EXAME', isMandatory: true },
        ],
      ]);
      const apacPool = { tryAllocateNextApacNumber: jest.fn().mockResolvedValue('252670087701-9') };
      const service = new OciService(db as any, undefined, undefined, undefined, undefined, apacPool as any);
      jest.spyOn(service, 'getEpisodeById').mockResolvedValue({ id: 'created-ep', status: 'SOLICITADA' } as any);

      const res = await service.createEpisode(adminUser, {
        patientId: 'p1',
        ociDefinitionId: 'def-1',
        cid10Primary: 'i10',
        clinicalHypothesis: 'HAS',
        clinicalJustification: 'Avaliação cardiológica',
      });

      expect(db.insert).toHaveBeenCalledTimes(3); // episode + 2 items
      expect(apacPool.tryAllocateNextApacNumber).toHaveBeenCalledTimes(1);
      expect(res.status).toBe('SOLICITADA');
    });
  });

  describe('listEpisodes, getActiveEpisodesForPatient & getKanbanBoard', () => {
    it('should return empty summary when no episodes exist', async () => {
      const db = createRichMockDb([[{ id: 'def-exists' }], []]);
      const service = new OciService(db as any);

      const res = await service.listEpisodes();
      expect(res.items).toEqual([]);
      expect(res.summary.total).toBe(0);
    });

    it('should enrich and filter episodes and build Kanban board', async () => {
      const episodes = [
        {
          id: 'ep1',
          protocolNumber: 'OCI-2026-0001',
          apacNumber: '252670087701-9',
          patientId: 'p1',
          ociDefinitionId: 'def1',
          executionScope: 'MUNICIPAL',
          requestingHealthCenterId: 'hc1',
          executingHealthCenterId: 'hc2',
          status: 'EM_EXECUCAO',
          createdAt: '2026-12-01T10:00:00Z',
          slaDeadlineDate: '2027-01-30',
        },
        {
          id: 'ep2',
          protocolNumber: 'OCI-2026-0002',
          apacNumber: null,
          patientId: 'p2',
          ociDefinitionId: 'def2',
          executionScope: 'REGIONAL_EXTERNA',
          requestingHealthCenterId: 'hc1',
          executingHealthCenterId: null,
          status: 'PRONTA_FATURAMENTO',
          createdAt: '2026-12-01T10:00:00Z',
          slaDeadlineDate: '2027-01-30',
        },
      ];
      const defs = [
        { id: 'def1', name: 'OCI CARDIO', formattedCode: '09.02.01.001-8', specialtyArea: 'CARDIOLOGIA', slaDays: 60 },
        { id: 'def2', name: 'OCI ONCO', formattedCode: '09.01.01.001-4', specialtyArea: 'ONCOLOGIA', slaDays: 30 },
      ];
      const pats = [
        { id: 'p1', name: 'Maria Silva', cpf: '12345678901', cns: '123', birthDate: '1980-01-01', gender: 'F' },
        { id: 'p2', name: 'João Souza', cpf: '98765432100', cns: '456', birthDate: '1970-01-01', gender: 'M' },
      ];
      const hcs = [
        { id: 'hc1', name: 'UBS Centro', cnes: '111' },
        { id: 'hc2', name: 'Policlínica', cnes: '222' },
      ];
      const items = [
        { id: 'i1', episodeId: 'ep1', isMandatory: true, status: 'REALIZADO' },
        { id: 'i2', episodeId: 'ep1', isMandatory: true, status: 'PENDENTE' },
      ];

      const db = createRichMockDb([[{ id: 'def-exists' }], episodes, defs, pats, hcs, items]);
      const service = new OciService(db as any);

      const res = await service.listEpisodes({
        status: 'EM_EXECUCAO',
        executionScope: 'MUNICIPAL',
        specialtyArea: 'CARDIOLOGIA',
        patientId: 'p1',
        search: 'maria',
      });

      expect(res.items).toHaveLength(1);
      expect(res.items[0].mandatoryProgress).toEqual({ done: 1, total: 2 });
      expect(res.summary.municipal).toBe(1);
      expect(res.summary.active).toBe(1);

      const dbKanban = createRichMockDb([[{ id: 'def-exists' }], episodes, defs, pats, hcs, items]);
      const svcKanban = new OciService(dbKanban as any);
      const board = await svcKanban.getKanbanBoard({ slaSemaphore: 'VERDE' });
      expect(board.columns).toHaveLength(7);
      expect(board.columns.find((c) => c.key === 'PRONTA_FATURAMENTO')?.count).toBe(1);
    });

    it('should return active episodes with items for patient', async () => {
      const db = createRichMockDb([[{ id: 'i1', episodeId: 'ep1' }]]);
      const service = new OciService(db as any);
      jest.spyOn(service, 'listEpisodes').mockResolvedValue({
        items: [
          { id: 'ep1', status: 'EM_EXECUCAO' },
          { id: 'ep2', status: 'FATURADA' },
        ],
        summary: {},
      } as any);

      const active = await service.getActiveEpisodesForPatient('p1');
      expect(active).toHaveLength(1);
      expect(active[0].items).toHaveLength(1);
    });
  });

  describe('getEpisodeById', () => {
    it('should throw NotFoundException when episode does not exist', async () => {
      const db = createRichMockDb([[]]);
      const service = new OciService(db as any);
      await expect(service.getEpisodeById('missing')).rejects.toThrow(/Episódio OCI não encontrado/i);
    });

    it('should hydrate full episode details including attachments, authorizations, and apacAudit', async () => {
      const ep = {
        id: 'ep1',
        ociDefinitionId: 'def1',
        patientId: 'p1',
        requestingHealthCenterId: 'hc1',
        executingHealthCenterId: 'hc2',
        requestedByUserId: 'u1',
        authorizedByUserId: 'u2',
        concludedByUserId: null,
        executionScope: 'MUNICIPAL',
        status: 'EM_EXECUCAO',
        apacNumber: '252670087701-9',
        apacStartCompetency: '2026-12',
        apacEndCompetency: '2027-01',
        createdAt: '2026-12-01T10:00:00Z',
        slaDeadlineDate: '2027-01-30',
      };
      const db = createRichMockDb([
        [ep],
        [{ id: 'def1', specialtyArea: 'CARDIOLOGIA', slaDays: 60 }],
        [{ id: 'p1', name: 'Maria', cpf: '12345678901' }],
        [{ phoneNumber: '83999990000' }],
        [{ id: 'hc1', name: 'UBS 1' }],
        [{ id: 'hc2', name: 'Policlínica' }],
        [
          { id: 'u1', name: 'Dr Solicitante', email: 'u1@test' },
          { id: 'u2', name: 'Regulador', email: 'u2@test' },
        ],
        [{ id: 'it1', procedureName: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA', category: 'CONSULTA', isMandatory: true, status: 'REALIZADO' }],
        [{ id: 'att1', uploadedByUserId: 'u3' }],
        [{ id: 'auth1', createdByUserId: 'u2' }],
        [{ id: 'u3', name: 'Enfermeira', email: 'u3@test' }],
      ]);
      const catalog = { listDefinitions: jest.fn().mockResolvedValue([{ id: 'def1' }]) };
      const service = new OciService(db as any, undefined, catalog as any);

      const res = await service.getEpisodeById('ep1');
      expect(res.patient?.phone).toBe('83999990000');
      expect(res.items[0].procedureName).toBe('CONSULTA EM CARDIOLOGIA');
      expect(res.attachments[0].uploadedByUser?.name).toBe('Enfermeira');
      expect(res.authorizations[0].createdByUser?.name).toBe('Regulador');
      expect(res.apacAudit.readyForBilling).toBe(true);
    });
  });

  describe('authorizeEpisode, updateEpisodeItem & linkMedicalRecordToEpisode', () => {
    it('should authorize episode and compute end competency', async () => {
      const db = createRichMockDb([
        [{ id: 'ep1', ociDefinitionId: 'def1', status: 'SOLICITADA', apacNumber: null }],
        [{ id: 'def1', apacValidityCompetencies: 2 }],
      ]);
      const apacPool = { assignSpecificApacNumberInternal: jest.fn().mockResolvedValue('252670087701-9') };
      const service = new OciService(db as any, undefined, undefined, undefined, undefined, apacPool as any);
      jest.spyOn(service, 'getEpisodeById').mockResolvedValue({ id: 'ep1', status: 'AUTORIZADA' } as any);

      const res = await service.authorizeEpisode(adminUser, 'ep1', {
        apacNumber: '252670087701-9',
        startCompetency: '2026-12',
      });

      expect(apacPool.assignSpecificApacNumberInternal).toHaveBeenCalled();
      expect(db._updateChain.set).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'AUTORIZADA',
          apacStartCompetency: '2026-12',
          apacEndCompetency: '2027-01',
        }),
      );
      expect(res.status).toBe('AUTORIZADA');
    });

    it('should reject authorizing locked or missing episode', async () => {
      const dbMissing = createRichMockDb([[]]);
      const svcMissing = new OciService(dbMissing as any);
      await expect(svcMissing.authorizeEpisode(adminUser, 'x', {})).rejects.toThrow(/não encontrado/i);

      const dbLocked = createRichMockDb([[{ id: 'ep1', status: 'FATURADA' }]]);
      const svcLocked = new OciService(dbLocked as any);
      await expect(svcLocked.authorizeEpisode(adminUser, 'ep1', {})).rejects.toThrow(/Não é possível alterar autorização/i);
    });

    it('should advance status to AGUARDANDO_EXAMES when consultation done and mandatory exam pending', async () => {
      const db = createRichMockDb([
        [{ id: 'ep1', status: 'EM_EXECUCAO', firstConsultationDate: null }],
        [{ id: 'it1', episodeId: 'ep1', category: 'CONSULTA', status: 'AGENDADO', quantity: 1 }],
        [
          { id: 'it1', category: 'CONSULTA', status: 'REALIZADO', isMandatory: true },
          { id: 'it2', category: 'EXAME', status: 'PENDENTE', isMandatory: true },
        ],
      ]);
      const service = new OciService(db as any);
      jest.spyOn(service, 'getEpisodeById').mockResolvedValue({ id: 'ep1', status: 'AGUARDANDO_EXAMES' } as any);

      await service.updateEpisodeItem('ep1', 'it1', { status: 'REALIZADO', performedAt: '2026-12-15' });
      const epUpdate = db._updateChain.set.mock.calls[1][0];
      expect(epUpdate.status).toBe('AGUARDANDO_EXAMES');
      expect(epUpdate.firstConsultationDate).toBe('2026-12-15');
    });

    it('should link medical record to episode and update consultation item', async () => {
      const db = createRichMockDb([
        [{ id: 'ep1', status: 'AUTORIZADA', firstConsultationDate: null, returnConsultationDate: null }],
        [{ id: 'it1', category: 'CONSULTA', status: 'PENDENTE', quantity: 1, performedAt: null, resultSummary: null }],
      ]);
      const service = new OciService(db as any);

      await service.linkMedicalRecordToEpisode('ep1', 'mr-1', '2026-12-15T10:00:00Z', 'Paciente estável');
      expect(db.update).toHaveBeenCalledTimes(2);
      expect(db._updateChain.set).toHaveBeenLastCalledWith(
        expect.objectContaining({
          firstConsultationDate: '2026-12-15',
          status: 'EM_EXECUCAO',
        }),
      );
    });
  });

  describe('concludeEpisode, transitionEpisodeStatus & billEpisodeApac', () => {
    it('should conclude MUNICIPAL episode as PRONTA_FATURAMENTO and spawn child on PROGRESSAO_OCI', async () => {
      const db = createRichMockDb([
        [
          {
            id: 'ep1',
            protocolNumber: 'OCI-2026-0001',
            patientId: 'p1',
            requestingHealthCenterId: 'hc1',
            executionScope: 'MUNICIPAL',
            apacNumber: '252670087701-9',
            cid10Primary: 'I10',
            clinicalHypothesis: 'HAS',
          },
        ],
        [{ id: 'it1', isMandatory: true, status: 'REALIZADO' }],
      ]);
      const service = new OciService(db as any);
      jest.spyOn(service, 'createEpisode').mockResolvedValue({ id: 'ep-child' } as any);
      jest.spyOn(service, 'getEpisodeById').mockResolvedValue({ id: 'ep1', status: 'PRONTA_FATURAMENTO' } as any);

      const res = await service.concludeEpisode(adminUser, 'ep1', {
        outcomeType: 'PROGRESSAO_OCI',
        nextOciDefinitionId: 'def-next',
        counterReferralOrientations: 'Encaminhar para OCI 2',
      });

      expect(service.createEpisode).toHaveBeenCalled();
      expect(res.nextEpisode).toEqual({ id: 'ep-child' });
    });

    it('should transition episode status for non-FATURADA statuses', async () => {
      const db = createRichMockDb([[{ id: 'ep1', status: 'SOLICITADA' }]]);
      const service = new OciService(db as any);
      jest.spyOn(service, 'getEpisodeById').mockResolvedValue({ id: 'ep1', status: 'DEVOLVIDA' } as any);

      const res = await service.transitionEpisodeStatus('ep1', { status: 'DEVOLVIDA' });
      expect(res.status).toBe('DEVOLVIDA');
    });

    it('should bill MUNICIPAL episode as FATURADA when all checks pass', async () => {
      const db = createRichMockDb([
        [{ id: 'ep1', patientId: 'p1', executionScope: 'MUNICIPAL', apacNumber: '252670087701-9', apacStartCompetency: '2026-12' }],
        [{ id: 'p1', cpf: '12345678901' }],
        [{ id: 'it1', isMandatory: true, status: 'REALIZADO' }],
      ]);
      const service = new OciService(db as any);
      jest.spyOn(service, 'getEpisodeById').mockResolvedValue({ id: 'ep1', status: 'FATURADA' } as any);

      const res = await service.billEpisodeApac(adminUser, 'ep1', { billingNotes: 'OK' });
      expect(res.status).toBe('FATURADA');
    });
  });

  describe('listAvailableSlots & scheduleEpisodeItem', () => {
    it('should return empty array when no slots exist', async () => {
      const db = createRichMockDb([[]]);
      const service = new OciService(db as any);
      expect(await service.listAvailableSlots()).toEqual([]);
    });

    it('should list and filter available slots matching OCI procedure', async () => {
      const db = createRichMockDb([
        [
          { id: 's1', scheduleId: 'sc1', date: '2026-12-20', time: '08:00', slotType: 'NORMAL' },
          { id: 's2', scheduleId: 'sc2', date: '2026-12-20', time: '09:00', slotType: 'NORMAL' },
        ],
        [
          { id: 'sc1', isActive: true, executingHealthCenterId: 'hc1', doctorId: 'd1', procedureId: 'pr1', procedureGroupId: null, cbo: '225120', scheduleType: 'CONSULTA' },
          { id: 'sc2', isActive: false, executingHealthCenterId: 'hc1', doctorId: 'd1', procedureId: 'pr1', procedureGroupId: null, cbo: '225120', scheduleType: 'CONSULTA' },
        ],
        [{ id: 'hc1', name: 'Policlínica' }],
        [{ id: 'd1', userId: 'u1' }],
        [{ id: 'pr1', code: '0301010072', name: 'CONSULTA EM CARDIOLOGIA' }],
        [{ doctorId: 'd1', specialtyId: 'sp1' }],
        [{ id: 'u1', name: 'Dr Carlos' }],
        [{ id: 'sp1', name: 'CARDIOLOGIA' }],
      ]);
      const service = new OciService(db as any);

      const slots = await service.listAvailableSlots({
        specialtyArea: 'CARDIOLOGIA',
        category: 'CONSULTA',
        executingHealthCenterId: 'hc1',
        search: 'carlos',
      });

      expect(slots).toHaveLength(1);
      expect(slots[0]?.doctorName).toBe('Dr Carlos');
    });

    it('should reschedule slot, release old slot, and advance AUTORIZADA to EM_EXECUCAO', async () => {
      const db = createRichMockDb([
        [{ id: 'ep1', patientId: 'p1', status: 'AUTORIZADA' }],
        [{ id: 'it1', episodeId: 'ep1', scheduleSlotId: 'old-slot', executingUnitName: null }],
        [{ id: 'new-slot', status: 'DISPONIVEL', scheduleId: 'sc1', date: '2026-12-21', time: '10:00' }],
        [{ id: 'sc1', executingHealthCenterId: 'hc1' }],
        [{ id: 'hc1', name: 'Policlínica Municipal' }],
      ]);
      const service = new OciService(db as any);
      jest.spyOn(service, 'getEpisodeById').mockResolvedValue({ id: 'ep1', status: 'EM_EXECUCAO' } as any);

      const res = await service.scheduleEpisodeItem(adminUser, 'ep1', 'it1', {
        scheduleSlotId: 'new-slot',
        preparationNotes: 'Jejum 8h',
      });

      expect(db.update).toHaveBeenCalledTimes(4); // release old slot + book new slot + update item + update episode
      expect(res.status).toBe('EM_EXECUCAO');
    });

    it('should reject scheduleEpisodeItem when neither slot nor scheduledDate is provided', async () => {
      const db = createRichMockDb([
        [{ id: 'ep1', patientId: 'p1', status: 'AUTORIZADA' }],
        [{ id: 'it1', episodeId: 'ep1', scheduleSlotId: null, scheduledDate: null }],
      ]);
      const service = new OciService(db as any);

      await expect(service.scheduleEpisodeItem(adminUser, 'ep1', 'it1', {})).rejects.toThrow(
        /Informe uma vaga da agenda ou uma data/i,
      );
    });
  });

  describe('updateEpisode, authorizations & deleteEpisode', () => {
    it('should update episode fields and release APAC when cleared by authorized user', async () => {
      const db = createRichMockDb([
        [{ id: 'ep1', status: 'AUTORIZADA', apacNumber: '252670087701-9', cid10Primary: 'I10' }],
      ]);
      const apacPool = { releaseApacNumberForEpisode: jest.fn().mockResolvedValue(undefined) };
      const service = new OciService(db as any, undefined, undefined, undefined, undefined, apacPool as any);
      jest.spyOn(service, 'getEpisodeById').mockResolvedValue({ id: 'ep1' } as any);

      await service.updateEpisode(adminUser, 'ep1', {
        apacNumber: '',
        cid10Primary: 'i11',
        clinicalHypothesis: 'Nova hipótese',
      });

      expect(apacPool.releaseApacNumberForEpisode).toHaveBeenCalledWith('ep1', '252670087701-9');
      expect(db.update).toHaveBeenCalledTimes(1);
    });

    it('should add episode authorization and preserve legacy authorization when non-primary', async () => {
      const db = createRichMockDb([
        [
          {
            id: 'ep1',
            ociDefinitionId: 'def1',
            status: 'SOLICITADA',
            apacNumber: null,
            sisregKey: 'OLD-SISREG',
            externalExecutingUnitName: 'Hosp Regional',
          },
        ],
        [{ id: 'def1', apacValidityCompetencies: 2 }],
        [],
      ]);
      const apacPool = { assignSpecificApacNumberInternal: jest.fn().mockResolvedValue('252670087701-9') };
      const service = new OciService(db as any, undefined, undefined, undefined, undefined, apacPool as any);
      jest.spyOn(service, 'getEpisodeById').mockResolvedValue({ id: 'ep1', status: 'AUTORIZADA' } as any);

      const res = await service.addEpisodeAuthorization(adminUser, 'ep1', {
        apacNumber: '252670087701-9',
        sisregKey: 'NEW-SISREG',
        executingUnitName: 'Policlínica',
        executingUnitCnes: '1234567',
        startCompetency: '2026-12',
        isPrimary: true,
      });

      expect(db.insert).toHaveBeenCalledTimes(1);
      expect(db.update).toHaveBeenCalledTimes(1);
      expect(res.status).toBe('AUTORIZADA');
    });

    it('should delete episode authorization and block non-authorized role when APAC present', async () => {
      const dbBlocked = createRichMockDb([
        [{ id: 'ep1', status: 'AUTORIZADA' }],
        [{ id: 'auth1', apacNumber: '252670087701-9' }],
      ]);
      const svcBlocked = new OciService(dbBlocked as any);
      await expect(
        svcBlocked.deleteEpisodeAuthorization({ id: 'u2', activeProfileName: 'Recepcionista' }, 'ep1', 'auth1'),
      ).rejects.toThrow(/remover uma autorização com número APAC/i);

      const dbOk = createRichMockDb([
        [{ id: 'ep1', status: 'AUTORIZADA' }],
        [{ id: 'auth1', apacNumber: '252670087701-9' }],
      ]);
      const svcOk = new OciService(dbOk as any);
      jest.spyOn(svcOk, 'getEpisodeById').mockResolvedValue({ id: 'ep1' } as any);

      await svcOk.deleteEpisodeAuthorization(adminUser, 'ep1', 'auth1');
      expect(dbOk.delete).toHaveBeenCalledTimes(1);
    });

    it('should delete episode, release slots, release APAC numbers, and unlink records', async () => {
      const db = createRichMockDb([
        [{ id: 'ep1', status: 'EM_EXECUCAO', protocolNumber: 'OCI-2026-0001', apacNumber: '252670087701-9' }],
        [
          { id: 'it1', scheduleSlotId: 'slot-1', status: 'AGENDADO' },
          { id: 'it2', scheduleSlotId: 'slot-2', status: 'REALIZADO' },
        ],
      ]);
      const service = new OciService(db as any);

      const res = await service.deleteEpisode(adminUser, 'ep1');

      expect(db.update).toHaveBeenCalledTimes(5); // slots + apac by epId + apac by number + medicalRecords + child episodes
      expect(db.delete).toHaveBeenCalledTimes(1);
      expect(res).toEqual({
        deleted: true,
        id: 'ep1',
        protocolNumber: 'OCI-2026-0001',
        releasedApacNumber: '252670087701-9',
      });
    });
  });
});
