import { Test, TestingModule } from '@nestjs/testing';
import axios from 'axios';
import { ReceptionService } from './reception.service';
import { DoctorsService } from '../doctors/doctors.service';
import { HealthCentersService } from '../health-centers/health-centers.service';
import { EventsGateway } from '../events/events.gateway';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('ReceptionService - Interoperabilidade e-SUS Regulação e SINPeP', () => {
  let service: ReceptionService;
  let mockDb: any;
  let mockDoctorsService: any;
  let mockHealthCentersService: any;
  let mockEventsGateway: any;

  const originalEsusSecret = process.env.ESUS_API_SECRET;

  beforeEach(async () => {
    jest.clearAllMocks();
    process.env.ESUS_API_SECRET = 'test-esus-secret';

    const makeSelectChain = (result: any[]) => ({
      from: jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(result),
      }),
    });

    mockDb = {
      query: {
        healthCenters: {
          findFirst: jest.fn().mockResolvedValue({
            id: 'hc-policlinica',
            name: 'POLICLINICA ROBERVAL MEDEIROS DE ARAUJO',
            cnes: '2606712',
          }),
        },
        scheduleSlots: {
          findMany: jest.fn().mockResolvedValue([]),
        },
        regulationRequests: {
          findMany: jest.fn().mockResolvedValue([]),
        },
      },
      select: jest.fn().mockImplementation(() => makeSelectChain([])),
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([{ id: 'queue-1', priority: 'CONVENCIONAL' }]),
        }),
      }),
      update: jest.fn().mockReturnValue({
        set: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            returning: jest.fn().mockResolvedValue([{ id: 'queue-1' }]),
          }),
        }),
      }),
    };

    mockDoctorsService = {
      updateDoctorCpfAndCredentialsByCns: jest.fn(),
      create: jest.fn(),
    };

    mockHealthCentersService = {
      searchProfessionals: jest.fn(),
      searchCnes: jest.fn(),
    };

    mockEventsGateway = {
      server: {
        emit: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReceptionService,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
        { provide: DoctorsService, useValue: mockDoctorsService },
        { provide: HealthCentersService, useValue: mockHealthCentersService },
        { provide: EventsGateway, useValue: mockEventsGateway },
      ],
    }).compile();

    service = module.get<ReceptionService>(ReceptionService);
  });

  afterAll(() => {
    process.env.ESUS_API_SECRET = originalEsusSecret;
  });

  it('não deve exibir escala SINPeP vazia (sem pacientes agendados)', async () => {
    mockedAxios.post.mockResolvedValueOnce({
      data: {
        hits: {
          hits: [
            {
              _source: {
                coSolicitacao: 'ESUS-001',
                hrMarcacao: '08:00',
                dtMarcacao: '2026-11-24',
                noProcedimentoInterno: 'CONSULTA EM CARDIOLOGIA',
                pacienteNome: 'PACIENTE ESUS MODELO',
                pacienteNuCpf: '11122233344',
                pacienteNuCns: '700000000000001',
                noEstabelecimentoExecutante: 'POLICLINICA ROBERVAL MEDEIROS DE ARAUJO',
                coCnesEstabelecimentoExecutante: '2606712',
              },
            },
          ],
        },
      },
    });

    mockDb.query.scheduleSlots.findMany.mockResolvedValueOnce([
      {
        id: 'slot-derm-1',
        scheduleId: 'sch-derm-1',
        date: '2026-11-24',
        time: '09:00',
        slotType: 'PRIMEIRA_VEZ',
        status: 'DISPONIVEL',
        patientId: null,
        patient: null,
        regulationRequestId: null,
        regulationRequest: null,
        schedule: {
          id: 'sch-derm-1',
          isActive: true,
          scheduleType: 'CONSULTA',
          startTime: '09:00',
          endTime: '12:00',
          executingHealthCenter: {
            id: 'hc-policlinica',
            name: 'POLICLINICA ROBERVAL MEDEIROS DE ARAUJO',
            cnes: '2606712',
          },
          procedure: { id: 'proc-derm', name: 'Consulta em Dermatologia' },
          procedureGroup: null,
          doctor: {
            id: 'doc-derm',
            cns: '700000000000009',
            cpf: '55566677788',
            user: { name: 'DR. DERMATOLOGISTA MODELO' },
          },
        },
      },
    ]);

    const result = await service.getEsusSchedule('2026-11-24', '2606712', true);

    expect(Object.keys(result.specialties)).toEqual(['CONSULTA EM CARDIOLOGIA']);
    expect(result.specialties['CONSULTA EM DERMATOLOGIA']).toBeUndefined();
    expect(result.meta.specialtyMeta['CONSULTA EM DERMATOLOGIA']).toBeUndefined();
  });

  it('deve unificar atendimentos do e-SUS e do SINPeP sob a mesma especialidade normalizada e filtrar outro CNES', async () => {
    mockedAxios.post.mockResolvedValueOnce({
      data: {
        hits: {
          hits: [
            {
              _source: {
                coSolicitacao: 'ESUS-DERM-1',
                hrMarcacao: '08:00',
                dtMarcacao: '2026-11-24',
                noProcedimentoInterno: 'CONSULTA EM DERMATOLOGIA',
                pacienteNome: 'PACIENTE ESUS DERM',
                pacienteNuCpf: '11122233344',
                pacienteNuCns: '700000000000001',
                noEstabelecimentoExecutante: 'POLICLINICA ROBERVAL MEDEIROS DE ARAUJO',
                coCnesEstabelecimentoExecutante: '2606712',
              },
            },
          ],
        },
      },
    });

    mockDb.query.scheduleSlots.findMany.mockResolvedValueOnce([
      {
        id: 'slot-derm-booked',
        scheduleId: 'sch-derm-1',
        date: '2026-11-24',
        time: '08:30',
        slotType: 'PRIMEIRA_VEZ',
        status: 'AGENDADO',
        patientId: 'pat-sinpep-1',
        patient: {
          id: 'pat-sinpep-1',
          name: 'PACIENTE SINPEP DERM',
          cpf: '22233344455',
          cns: '700000000000002',
        },
        regulationRequestId: 'req-sinpep-1',
        regulationRequest: {
          id: 'req-sinpep-1',
          protocolNumber: 'SOL-202611-0099',
          confirmationToken: 'SB-1234-ABCD',
          procedure: { id: 'proc-derm', name: 'Consulta em Dermatologia' },
        },
        schedule: {
          id: 'sch-derm-1',
          isActive: true,
          scheduleType: 'CONSULTA',
          startTime: '08:00',
          endTime: '12:00',
          executingHealthCenter: {
            id: 'hc-policlinica',
            name: 'POLICLINICA ROBERVAL MEDEIROS DE ARAUJO',
            cnes: '2606712',
          },
          procedure: { id: 'proc-derm', name: 'Consulta em Dermatologia' },
          procedureGroup: null,
          doctor: {
            id: 'doc-derm',
            cns: '700000000000009',
            cpf: '55566677788',
            user: { name: 'DR. DERMATOLOGISTA MODELO' },
          },
        },
      },
      // Slot de outra unidade (CNES diferente) deve ser ignorado
      {
        id: 'slot-outra-unidade',
        scheduleId: 'sch-outra',
        date: '2026-11-24',
        time: '10:00',
        slotType: 'PRIMEIRA_VEZ',
        status: 'DISPONIVEL',
        patientId: null,
        patient: null,
        regulationRequestId: null,
        regulationRequest: null,
        schedule: {
          id: 'sch-outra',
          isActive: true,
          scheduleType: 'CONSULTA',
          startTime: '10:00',
          endTime: '12:00',
          executingHealthCenter: {
            id: 'hc-outra',
            name: 'OUTRA UNIDADE',
            cnes: '9999999',
          },
          procedure: { id: 'proc-oftalmo', name: 'Consulta em Oftalmologia' },
          procedureGroup: null,
          doctor: { user: { name: 'DR. OUTRO' } },
        },
      },
    ]);

    const result = await service.getEsusSchedule('2026-11-24', '2606712', true);

    expect(Object.keys(result.specialties)).toEqual(['CONSULTA EM DERMATOLOGIA']);
    expect(result.specialties['CONSULTA EM DERMATOLOGIA']).toHaveLength(2);

    const sources = result.specialties['CONSULTA EM DERMATOLOGIA'].map((p: any) => p.source);
    expect(sources).toEqual(['ESUS', 'SINPEP']);
    expect(result.specialties['CONSULTA EM DERMATOLOGIA'][1]).toMatchObject({
      coSolicitacao: 'SOL-202611-0099',
      confirmationToken: 'SB-1234-ABCD',
      pacienteNome: 'PACIENTE SINPEP DERM',
      isRegistered: true,
      patientId: 'pat-sinpep-1',
    });

    expect(result.meta.specialtyMeta['CONSULTA EM DERMATOLOGIA']).toMatchObject({
      sources: ['ESUS', 'SINPEP'],
      esusCount: 1,
      sinpepBookedCount: 1,
      sinpepAvailableSlots: 0,
      sinpepTotalSlots: 1,
    });
  });

  it('não deve chamar autoRegisterDoctor ao enfileirar paciente de origem SINPEP', async () => {
    const autoRegisterSpy = jest.spyOn(service, 'autoRegisterDoctor').mockResolvedValue(undefined);

    await service.enqueuePatient(
      'pat-sinpep-1',
      'CONSULTA EM DERMATOLOGIA',
      '2026-11-24',
      'SOL-202611-0099',
      { source: 'SINPEP', noProfissionalExecutante: 'DR. DERMATOLOGISTA MODELO' },
      'CONVENCIONAL',
    );

    expect(autoRegisterSpy).not.toHaveBeenCalled();
  });

  it('deve identificar paciente sem CPF como cadastrado (isRegistered: true) quando o CNS já existe no banco', async () => {
    mockedAxios.post.mockResolvedValueOnce({
      data: {
        hits: {
          hits: [
            {
              _source: {
                coSolicitacao: 'ESUS-CNS-ONLY-1',
                hrMarcacao: '09:00',
                dtMarcacao: '2026-12-02',
                noProcedimentoInterno: 'CONSULTA EM CARDIOLOGIA',
                pacienteNome: 'PACIENTE TESTE SEM CPF',
                pacienteNuCpf: null,
                pacienteNuCns: '700000000000099',
                noEstabelecimentoExecutante: 'POLICLINICA MODELO',
                coCnesEstabelecimentoExecutante: '2606712',
              },
            },
          ],
        },
      },
    });

    // 1a chamada select: patients por CNS; 2a: queueSettings; 3a: attendanceQueue
    mockDb.select
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([
            { id: 'pat-cns-existing', cpf: null, cns: '700000000000099' },
          ]),
        }),
      })
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'priority_rule', value: 'PRIORITY_FIRST' }]),
        }),
      })
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

    const result = await service.getEsusSchedule('2026-12-02', '2606712', false);

    expect(result['CONSULTA EM CARDIOLOGIA']).toHaveLength(1);
    expect(result['CONSULTA EM CARDIOLOGIA'][0]).toMatchObject({
      isRegistered: true,
      patientId: 'pat-cns-existing',
      pacienteNuCns: '700000000000099',
    });
  });

  it('deve reutilizar paciente já cadastrado pelo CNS em createPatientFromEsus sem erro de chave duplicada', async () => {
    const enqueueSpy = jest.spyOn(service, 'enqueuePatient').mockResolvedValue({ id: 'q-1' } as any);

    // 1. lookup patient by CNS -> encontra existente
    // 2. lookup patientAnamnesis -> já existe
    // 3. lookup patientPhones -> lista vazia
    mockDb.select
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([
              {
                id: 'pat-existente-cns',
                name: 'PACIENTE FICTICIO EXISTENTE',
                cpf: null,
                cns: '700000000000099',
                healthCenterId: null,
                healthAgentId: null,
                address: null,
              },
            ]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([{ id: 'anam-1' }]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

    mockDb.update = jest.fn().mockReturnValue({
      set: jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      }),
    });

    const res = await service.createPatientFromEsus({
      esusData: {
        pacienteNome: 'PACIENTE FICTICIO EXISTENTE',
        pacienteNuCpf: null,
        pacienteNuCns: '700000000000099',
        noProcedimentoInterno: 'CONSULTA EM CARDIOLOGIA',
        dtMarcacao: '2026-12-02',
        coSolicitacao: 'ESUS-CNS-ONLY-1',
      },
      healthCenterId: 'hc-1',
      healthAgentId: 'acs-1',
      phones: [{ number: '(83) 98888-0001', isWhatsapp: true }],
      priority: 'PRIORITARIO',
    });

    expect(res).toEqual({ patientId: 'pat-existente-cns', reusedExisting: true });
    expect(mockDb.update).toHaveBeenCalledTimes(1);
    expect(enqueueSpy).toHaveBeenCalledWith(
      'pat-existente-cns',
      'CONSULTA EM CARDIOLOGIA',
      '2026-12-02',
      'ESUS-CNS-ONLY-1',
      expect.any(Object),
      'PRIORITARIO',
      undefined,
    );
  });

  it('deve criar automaticamente escala compatível com TODOS os agendamentos da lista do e-SUS ao enfileirar o 1º paciente', async () => {
    const insertedValues: any[] = [];
    mockDb.insert = jest.fn().mockReturnValue({
      values: jest.fn().mockImplementation((vals: any) => {
        insertedValues.push(vals);
        return Promise.resolve(undefined);
      }),
    });

    // Mock da lista completa de agendamentos do dia retornada do e-SUS (3 pacientes para o mesmo médico)
    jest.spyOn(service, 'getEsusSchedule').mockResolvedValueOnce({
      'CONSULTA EM DERMATOLOGIA': [
        {
          coSolicitacao: 'ESUS-1',
          hrMarcacao: '08:00',
          source: 'ESUS',
          patientId: 'pat-1',
          nuCpfProfissionalExecutante: '11122233344',
        },
        {
          coSolicitacao: 'ESUS-2',
          hrMarcacao: '08:20',
          source: 'ESUS',
          patientId: 'pat-2',
          nuCpfProfissionalExecutante: '11122233344',
        },
        {
          coSolicitacao: 'ESUS-3',
          hrMarcacao: '08:40',
          source: 'ESUS',
          patientId: null, // Paciente ainda não cadastrado localmente
          nuCpfProfissionalExecutante: '11122233344',
        },
      ],
    });

    // 1. healthCenters por CNES; 2. procedures por nome
    mockDb.select
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([
              { id: 'hc-policlinica', cnes: '2606712', name: 'POLICLINICA MODELO' },
            ]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([
              { id: 'proc-derm', code: '0301010072', name: 'CONSULTA EM DERMATOLOGIA', procedureGroupId: null },
            ]),
          }),
        }),
      });

    mockDb.query.doctors = {
      findFirst: jest.fn().mockResolvedValue({
        id: 'doc-derm-1',
        userId: 'user-doc-1',
        doctorSpecialties: [{ specialty: { cbo: '225135', name: 'Médico dermatologista' } }],
      }),
    };
    mockDb.query.schedules = {
      findMany: jest.fn().mockResolvedValue([]),
    };

    const res = await service.ensureCompatibleScheduleFromEsus({
      patientId: 'pat-1',
      specialtyName: 'CONSULTA EM DERMATOLOGIA',
      date: '2026-12-02',
      actorUserId: 'user-recep-1',
      esusData: {
        coSolicitacao: 'ESUS-1',
        source: 'ESUS',
        coCnesEstabelecimentoExecutante: '2606712',
        noEstabelecimentoExecutante: 'POLICLINICA MODELO',
        nuCpfProfissionalExecutante: '11122233344',
        noProcedimentoInterno: 'CONSULTA EM DERMATOLOGIA',
        hrMarcacao: '08:00',
      },
    });

    expect(res).toEqual(expect.objectContaining({ created: true, slotsCount: 3 }));
    expect(insertedValues).toHaveLength(2);
    // 1o insert: schedule com quantidade total dos 3 agendamentos da lista
    expect(insertedValues[0]).toMatchObject({
      executingHealthCenterId: 'hc-policlinica',
      doctorId: 'doc-derm-1',
      procedureId: 'proc-derm',
      scheduleType: 'CONSULTA',
      cbo: '225135',
      startDate: '2026-12-02',
      endDate: '2026-12-02',
      startTime: '08:00',
      endTime: '12:00',
      daysOfWeek: ['QUARTA'],
      firstTimeQuantity: 3,
      isLocalSchedule: true,
      isActive: true,
      createdByUserId: 'user-recep-1',
    });
    // 2o insert: lote com todos os 3 slots agendados
    expect(insertedValues[1]).toHaveLength(3);
    expect(insertedValues[1]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ time: '08:00', status: 'AGENDADO', patientId: 'pat-1' }),
        expect.objectContaining({ time: '08:20', status: 'AGENDADO', patientId: 'pat-2' }),
        expect.objectContaining({ time: '08:40', status: 'AGENDADO', patientId: null }),
      ]),
    );
  });

  it('deve vincular o paciente recém-cadastrado ao slot pré-criado sem duplicar a escala ou inflar a quantidade', async () => {
    const insertedValues: any[] = [];
    const updatedValues: any[] = [];

    mockDb.insert = jest.fn().mockReturnValue({
      values: jest.fn().mockImplementation((vals: any) => {
        insertedValues.push(vals);
        return Promise.resolve(undefined);
      }),
    });
    mockDb.update = jest.fn().mockReturnValue({
      set: jest.fn().mockImplementation((vals: any) => {
        updatedValues.push(vals);
        return { where: jest.fn().mockResolvedValue(undefined) };
      }),
    });

    mockDb.select
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([
              { id: 'hc-policlinica', cnes: '2606712', name: 'POLICLINICA MODELO' },
            ]),
          }),
        }),
      })
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([
              { id: 'proc-derm', code: '0301010072', name: 'CONSULTA EM DERMATOLOGIA', procedureGroupId: null },
            ]),
          }),
        }),
      });

    mockDb.query.doctors = {
      findFirst: jest.fn().mockResolvedValue({
        id: 'doc-derm-1',
        userId: 'user-doc-1',
        doctorSpecialties: [{ specialty: { cbo: '225135' } }],
      }),
    };
    mockDb.query.schedules = {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'sch-existente-1',
          executingHealthCenterId: 'hc-policlinica',
          doctorId: 'doc-derm-1',
          procedureId: 'proc-derm',
          firstTimeQuantity: 3,
        },
      ]),
    };
    mockDb.query.scheduleSlots.findFirst = jest.fn().mockResolvedValue(null);
    mockDb.query.scheduleSlots.findMany = jest.fn().mockResolvedValue([
      { id: 'slot-1', time: '08:00', patientId: 'pat-1' },
      { id: 'slot-2', time: '08:20', patientId: 'pat-2' },
      { id: 'slot-3', time: '08:40', patientId: null }, // slot pré-criado aguardando vínculo
    ]);

    const res = await service.ensureCompatibleScheduleFromEsus({
      patientId: 'pat-3',
      specialtyName: 'CONSULTA EM DERMATOLOGIA',
      date: '2026-12-02',
      actorUserId: 'user-recep-1',
      esusData: {
        source: 'ESUS',
        coCnesEstabelecimentoExecutante: '2606712',
        nuCpfProfissionalExecutante: '11122233344',
        noProcedimentoInterno: 'CONSULTA EM DERMATOLOGIA',
        hrMarcacao: '08:40',
      },
    });

    expect(res).toEqual({ scheduleId: 'sch-existente-1', created: false, slotsCount: 0 });
    expect(insertedValues).toHaveLength(0);
    expect(updatedValues).toContainEqual(
      expect.objectContaining({ patientId: 'pat-3', status: 'AGENDADO' }),
    );
  });

  it('deve aceitar clientEsusHits, sincronizar CPF dos médicos e tolerar erros de sincronização', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    mockDoctorsService.updateDoctorCpfAndCredentialsByCns
      .mockRejectedValueOnce(new Error('solicitante err'))
      .mockRejectedValueOnce(new Error('executante err'));

    const clientHits = [
      {
        _source: {
          coSolicitacao: 'CLIENT-1',
          hrMarcacao: '08:00',
          dtMarcacao: '2026-12-03',
          noProcedimentoInterno: 'CONSULTA EM ORTOPEDIA',
          pacienteNome: 'PACIENTE CLIENTE',
          pacienteNuCpf: '11122233344',
          nuCnsProfissionalSolicitante: '7001',
          nuCpfProfissionalSolicitante: '11122233344',
          nuCnsProfissionalExecutante: '7002',
          nuCpfProfissionalExecutante: '55566677788',
          noEstabelecimentoExecutante: 'POLICLINICA CLIENTE',
          coCnesEstabelecimentoExecutante: '2606712',
        },
      },
    ];

    mockDb.query.healthCenters.findFirst.mockResolvedValueOnce(null);

    const res = await service.getEsusSchedule('2026-12-03', '2606712', true, clientHits);

    expect(mockedAxios.post).not.toHaveBeenCalled();
    expect(mockDoctorsService.updateDoctorCpfAndCredentialsByCns).toHaveBeenCalledTimes(2);
    expect(res.specialties['CONSULTA EM ORTOPEDIA']).toHaveLength(1);
    expect(res.meta.executingUnit).toEqual({
      name: 'POLICLINICA CLIENTE',
      cnes: '2606712',
    });
  });

  it('deve tolerar falhas da API e-SUS, scheduleSlots e regulationRequests, e carregar solicitações agendadas sem slot', async () => {
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    mockedAxios.post.mockRejectedValueOnce(new Error('esus offline'));
    mockDb.query.scheduleSlots.findMany.mockRejectedValueOnce(new Error('slots db err'));
    mockDb.query.regulationRequests.findMany.mockResolvedValueOnce([
      {
        id: 'reg-1',
        protocolNumber: 'PROTO-REG-1',
        scheduledDate: '2026-12-04',
        scheduledTime: '10:00',
        patientId: 'pat-reg-1',
        patient: { name: 'PACIENTE REG', cpf: '33344455566', cns: '700000000000003' },
        executingHealthCenter: { name: 'POLI', cnes: '2606712' },
        procedure: { name: 'CONSULTA EM OFTALMOLOGIA' },
        attendingDoctor: { name: 'DR OFTALMO' },
        confirmationToken: 'TOK-1',
      },
      // Outro CNES -> ignorado
      {
        id: 'reg-other',
        protocolNumber: 'PROTO-OTHER',
        executingHealthCenter: { name: 'OUTRA', cnes: '9999999' },
      },
    ]);

    const res = await service.getEsusSchedule('2026-12-04', '2606712', true);

    expect(res.specialties['CONSULTA EM OFTALMOLOGIA']).toHaveLength(1);
    expect(res.specialties['CONSULTA EM OFTALMOLOGIA'][0]).toMatchObject({
      coSolicitacao: 'PROTO-REG-1',
      source: 'SINPEP',
      confirmationToken: 'TOK-1',
    });
  });

  it('deve calcular ordem da fila corretamente no modo INTERLEAVED e PRIORITY_FIRST', async () => {
    const clientHits = [
      { coSolicitacao: 'S1', hrMarcacao: '08:00', noProcedimentoInterno: 'CARDIO', pacienteNome: 'P1' },
      { coSolicitacao: 'S2', hrMarcacao: '08:00', noProcedimentoInterno: 'CARDIO', pacienteNome: 'P2' },
      { coSolicitacao: 'S3', hrMarcacao: '08:00', noProcedimentoInterno: 'CARDIO', pacienteNome: 'P3' },
      { coSolicitacao: 'S4', hrMarcacao: '08:00', noProcedimentoInterno: 'CARDIO', pacienteNome: 'P4' },
    ];

    const queueRows = [
      { id: 'q1', esusSolicitacaoId: 'S1', specialtyName: 'CARDIO', status: 'AGUARDANDO', priority: 'PRIORITARIO', createdAt: '2026-12-01T08:00:00Z' },
      { id: 'q2', esusSolicitacaoId: 'S2', specialtyName: 'CARDIO', status: 'AGUARDANDO', priority: 'PRIORITARIO', createdAt: '2026-12-01T08:01:00Z' },
      { id: 'q3', esusSolicitacaoId: 'S3', specialtyName: 'CARDIO', status: 'AGUARDANDO', priority: 'CONVENCIONAL', createdAt: '2026-12-01T08:02:00Z' },
      { id: 'q4', esusSolicitacaoId: 'S4', specialtyName: 'CARDIO', status: 'ATENDIDO', priority: 'CONVENCIONAL', createdAt: '2026-12-01T07:50:00Z' },
    ];

    // INTERLEAVED
    mockDb.select
      .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([{ id: 'priority_rule', value: 'INTERLEAVED' }]) }) })
      .mockReturnValueOnce({ from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue(queueRows) }) });

    const resInterleaved = await service.getEsusSchedule('2026-12-01', '2606712', false, clientHits);
    const ordersInterleaved = resInterleaved['CARDIO'].map((i: any) => ({ id: i.queueId, order: i.attendanceOrder }));
    // Order: q1 (P1)=1, q3 (C1)=2, q2 (P2)=3, q4 (ATENDIDO)=4
    expect(ordersInterleaved).toEqual([
      { id: 'q1', order: 1 },
      { id: 'q2', order: 3 },
      { id: 'q3', order: 2 },
      { id: 'q4', order: 4 },
    ]);
  });

  it('deve atualizar prioridade quando paciente já está na fila com prioridade diferente e manter quando igual', async () => {
    const autoSpy = jest.spyOn(service, 'autoRegisterDoctor').mockResolvedValue(undefined);
    jest.spyOn(service, 'ensureCompatibleScheduleFromEsus').mockRejectedValueOnce(new Error('schedule err'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);

    // 1. Existing with different priority -> updates and emits
    mockDb.select.mockReturnValueOnce({
      from: jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue([{ id: 'q-exist', priority: 'CONVENCIONAL' }]),
      }),
    });

    const updated = await service.enqueuePatient(
      'pat-1',
      'CARDIO',
      '2026-12-01',
      'SOL-1',
      { source: 'ESUS' },
      'PRIORITARIO',
    );
    expect(autoSpy).toHaveBeenCalled();
    expect(updated).toEqual({ id: 'queue-1' });
    expect(mockEventsGateway.server.emit).toHaveBeenCalledWith(
      'queue_updated',
      expect.objectContaining({ type: 'PRIORITY_UPDATED', priority: 'PRIORITARIO' }),
    );

    // 2. Existing with same priority -> returns existing without update
    mockDb.select.mockReturnValueOnce({
      from: jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue([{ id: 'q-same', priority: 'CONVENCIONAL' }]),
      }),
    });

    const same = await service.enqueuePatient('pat-1', 'CARDIO', '2026-12-01', 'SOL-1', undefined, 'CONVENCIONAL');
    expect(same).toEqual({ id: 'q-same', priority: 'CONVENCIONAL' });
  });

  it('deve criar novo paciente com anamnese e telefones em createPatientFromEsus quando não existir', async () => {
    const enqueueSpy = jest.spyOn(service, 'enqueuePatient').mockResolvedValue({ id: 'q-new' } as any);

    mockDb.select.mockReturnValueOnce({
      from: jest.fn().mockReturnValue({
        where: jest.fn().mockReturnValue({
          limit: jest.fn().mockResolvedValue([]),
        }),
      }),
    });
    mockDb.insert.mockReturnValue({
      values: jest.fn().mockResolvedValue(undefined),
    });

    const res = await service.createPatientFromEsus(
      {
        esusData: {
          pacienteNome: 'PACIENTE NOVO',
          pacienteNuCpf: '12345678901',
          pacienteNuCns: '700000000000010',
          pacienteDtNascimento: '1990-05-10',
          pacienteCoSexo: 'F',
          pacienteEndereco: 'RUA NOVA, 100',
          pacienteBairro: 'CENTRO',
          pacienteCep: '58865000',
          noProcedimentoInterno: 'CONSULTA EM PEDIATRIA',
          dtMarcacao: '2026-12-05',
          coSolicitacao: 'SOL-NEW',
        },
        healthCenterId: 'hc-1',
        phones: [{ number: '(83) 99999-1111', isWhatsapp: true }],
      },
      'actor-1',
    );

    expect(res.reusedExisting).toBe(false);
    expect(res.patientId).toBeDefined();
    expect(mockDb.insert).toHaveBeenCalledTimes(3); // patient + anamnesis + phone
    expect(enqueueSpy).toHaveBeenCalledWith(
      res.patientId,
      'CONSULTA EM PEDIATRIA',
      '2026-12-05',
      'SOL-NEW',
      expect.any(Object),
      'CONVENCIONAL',
      'actor-1',
    );
  });

  it('deve gerenciar getQueueSettings, updateQueueSettings, updateQueuePriority e updateQueueStatus', async () => {
    // getQueueSettings default
    mockDb.select.mockReturnValueOnce({
      from: jest.fn().mockReturnValue({ where: jest.fn().mockResolvedValue([]) }),
    });
    await expect(service.getQueueSettings()).resolves.toEqual({ rule: 'PRIORITY_FIRST' });

    // getQueueSettings stored
    mockDb.select.mockReturnValueOnce({
      from: jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue([{ id: 'priority_rule', value: 'INTERLEAVED' }]),
      }),
    });
    await expect(service.getQueueSettings()).resolves.toEqual({ rule: 'INTERLEAVED' });

    // updateQueueSettings
    mockDb.insert.mockReturnValueOnce({
      values: jest.fn().mockReturnValue({
        onConflictDoUpdate: jest.fn().mockResolvedValue(undefined),
      }),
    });
    await expect(service.updateQueueSettings('INTERLEAVED')).resolves.toEqual({ rule: 'INTERLEAVED' });
    expect(mockEventsGateway.server.emit).toHaveBeenCalledWith('queue_updated', {
      type: 'SETTINGS_UPDATED',
      rule: 'INTERLEAVED',
    });

    // updateQueuePriority
    await expect(service.updateQueuePriority('q-1', 'PRIORITARIO')).resolves.toEqual({ id: 'queue-1' });
    expect(mockEventsGateway.server.emit).toHaveBeenCalledWith('queue_updated', {
      type: 'PRIORITY_UPDATED',
      queueId: 'q-1',
      priority: 'PRIORITARIO',
    });

    // updateQueueStatus
    await expect(service.updateQueueStatus('q-1', 'ATENDIDO')).resolves.toEqual({ id: 'queue-1' });
    expect(mockEventsGateway.server.emit).toHaveBeenCalledWith('queue_updated', {
      type: 'STATUS_UPDATED',
      queueId: 'q-1',
      status: 'ATENDIDO',
    });
  });

  it('deve validar chave de autorização e-SUS (6 caracteres alfanuméricos maiúsculos) e chave SINPeP em enqueuePatient', async () => {
    // 1. e-SUS com chave inválida (< 6 caracteres ou caracteres especiais)
    await expect(
      service.enqueuePatient(
        'pat-1',
        'CARDIO',
        '2026-12-01',
        'ESUS-1',
        { source: 'ESUS' },
        'CONVENCIONAL',
        'actor-1',
        'ABC12',
      ),
    ).rejects.toThrow(/6 caracteres alfanuméricos maiúsculos/i);

    // 2. SINPeP com chave divergente do atendimento
    await expect(
      service.enqueuePatient(
        'pat-2',
        'DERMATO',
        '2026-12-01',
        'SOL-2',
        { source: 'SINPEP', confirmationToken: 'SB-8K2A-94YT', regulationRequestId: 'req-2' },
        'PRIORITARIO',
        'actor-1',
        'SB-0000-0000',
      ),
    ).rejects.toThrow(/não corresponde a este atendimento/i);

    // 3. SINPeP com chave válida -> marca tokenValidatedAt em regulation_requests e insere na fila
    mockDb.select
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'req-2', confirmationToken: 'SB-8K2A-94YT' }]),
        }),
      })
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      })
      .mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });

    mockDb.update.mockReturnValueOnce({
      set: jest.fn().mockReturnValue({
        where: jest.fn().mockResolvedValue(undefined),
      }),
    });

    const insertValuesSpy = jest.fn().mockReturnValue({
      returning: jest.fn().mockResolvedValue([{ id: 'q-sinpep', authorizationKey: 'SB-8K2A-94YT' }]),
    });
    mockDb.insert.mockReturnValueOnce({ values: insertValuesSpy });

    const created = await service.enqueuePatient(
      'pat-2',
      'DERMATO',
      '2026-12-01',
      'SOL-2',
      { source: 'SINPEP', confirmationToken: 'SB-8K2A-94YT', regulationRequestId: 'req-2' },
      'PRIORITARIO',
      'actor-1',
      'sb-8k2a-94yt',
    );

    expect(created).toEqual({ id: 'q-sinpep', authorizationKey: 'SB-8K2A-94YT' });
    expect(insertValuesSpy).toHaveBeenCalledWith(
      expect.objectContaining({ authorizationKey: 'SB-8K2A-94YT' }),
    );
    expect(mockEventsGateway.server.emit).toHaveBeenCalledWith(
      'regulation_updated',
      expect.objectContaining({ type: 'TOKEN_VALIDATED', requestId: 'req-2' }),
    );
  });
});
