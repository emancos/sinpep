import { BadRequestException } from '@nestjs/common';
import { OCI_CATALOG_35 } from './oci-catalog.data';
import {
  OciService,
  calculateAgeYears,
  computeEndCompetency,
  computeSlaInfo,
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
});
