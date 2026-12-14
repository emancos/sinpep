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
