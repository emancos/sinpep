import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { RegulationService } from './regulation.service';

function createMockRequest(overrides: Record<string, any> = {}) {
  return {
    id: 'req-1',
    protocolNumber: 'REG-2026-0001',
    status: 'PENDENTE_REGULACAO',
    type: 'CONSULTA',
    priority: 'NORMAL',
    cid10: 'I10',
    procedureId: 'proc-1',
    procedureGroupId: 'grp-1',
    specialtyId: 'spec-1',
    patientId: 'patient-1',
    requestingHealthCenterId: 'hc-1',
    executingHealthCenterId: null,
    clinicalJustification: 'Paciente apresenta hipertensão persistente há 3 meses.',
    notes: 'Sem observações adicionais.',
    returnEditableFields: [],
    createdAt: '2026-11-01T10:00:00.000Z',
    updatedAt: '2026-11-01T10:00:00.000Z',
    attachments: [
      { id: 'att-1', requestId: 'req-1', fileName: 'exame.pdf', fileUrl: 'https://drive.google.com/att-1' },
      { id: 'att-2', requestId: 'req-1', fileName: 'laudo.pdf', fileUrl: 'https://drive.google.com/att-2' },
    ],
    patient: {
      id: 'patient-1',
      name: 'José Paciente',
      birthDate: '1970-03-15',
      healthCenterId: 'hc-1',
      patientAnamnesis: {
        id: 'anam-1',
        patientId: 'patient-1',
        isHypertensive: false,
        isDiabetic: false,
        otherDiseases: null,
        isOncological: false,
        oncologicalStage: null,
        allergies: null,
        isPcd: false,
        pcdDescription: null,
        continuousMedications: [],
      },
    },
    ...overrides,
  };
}

function createRegulationMockDb(initialRequest = createMockRequest()) {
  let currentRequest = structuredClone(initialRequest);
  const insertedStatusHistory: any[] = [];
  const insertedPatientHistory: any[] = [];
  const insertedRequests: any[] = [];
  const insertedAttachments: any[] = [];
  const deleteCalls: any[] = [];
  const updateCalls: Array<{ setPayload: any }> = [];

  const db = {
    query: {
      regulationRequests: {
        findFirst: jest.fn(async () => structuredClone(currentRequest)),
      },
      patientAnamnesis: {
        findFirst: jest.fn(async () => structuredClone(currentRequest.patient.patientAnamnesis)),
      },
      patients: {
        findFirst: jest.fn(async () => structuredClone(currentRequest.patient)),
      },
      procedures: {
        findFirst: jest.fn(async () => ({ id: 'proc-2', procedureGroupId: 'grp-2', name: 'Ecocardiograma' })),
      },
      users: {
        findFirst: jest.fn(async () => ({
          id: 'user-sol-1',
          name: 'Maria UBS',
          email: 'maria@ubs.gov.br',
          phone: '(83) 99999-0000',
        })),
      },
      healthCenters: {
        findFirst: jest.fn(async () => ({ id: 'hc-1', name: 'UBS Centro', cnes: '1234567' })),
      },
    },
    update: jest.fn(() => ({
      set: jest.fn((payload: any) => ({
        where: jest.fn(async () => {
          updateCalls.push({ setPayload: payload });
          if (payload && 'returnEditableFields' in payload) {
            currentRequest.returnEditableFields = payload.returnEditableFields;
          }
          if (payload && 'status' in payload) {
            currentRequest.status = payload.status;
          }
          if (payload && 'cid10' in payload) {
            currentRequest.cid10 = payload.cid10;
          }
          if (payload && 'clinicalJustification' in payload) {
            currentRequest.clinicalJustification = payload.clinicalJustification;
          }
          if (payload && 'priority' in payload) {
            currentRequest.priority = payload.priority;
          }
          if (payload && 'procedureId' in payload) {
            currentRequest.procedureId = payload.procedureId;
          }
          if (payload && 'procedureGroupId' in payload) {
            currentRequest.procedureGroupId = payload.procedureGroupId;
          }
          if (payload && 'groupProcedures' in payload) {
            currentRequest.groupProcedures = payload.groupProcedures;
          }
          if (payload && 'type' in payload) {
            currentRequest.type = payload.type;
          }
          if (payload && 'isHypertensive' in payload) {
            currentRequest.patient.patientAnamnesis = {
              ...currentRequest.patient.patientAnamnesis,
              ...payload,
            };
          }
          return [currentRequest];
        }),
      })),
    })),
    delete: jest.fn(() => ({
      where: jest.fn(async () => {
        deleteCalls.push(true);
        return [];
      }),
    })),
    insert: jest.fn(() => ({
      values: jest.fn((valuesPayload: any) => {
        const items = Array.isArray(valuesPayload) ? valuesPayload : [valuesPayload];
        for (const item of items) {
          if (!item || typeof item !== 'object') continue;
          if ('newStatus' in item && 'requestId' in item) {
            insertedStatusHistory.push(item);
          } else if ('origin' in item && 'changes' in item) {
            insertedPatientHistory.push(item);
          } else if ('protocolNumber' in item) {
            insertedRequests.push(item);
          } else if ('fileUrl' in item) {
            insertedAttachments.push(item);
          }
        }
        return {
          returning: jest.fn(async () => items),
        };
      }),
    })),
    select: jest.fn(() => ({
      from: jest.fn(() => ({
        where: jest.fn(async () => [
          { id: 'proc-tc-1', code: '0206010079', name: 'Tomografia de Crânio' },
          { id: 'proc-tc-2', code: '0206020031', name: 'Tomografia de Tórax' },
          { id: 'proc-tc-3', code: '0206030010', name: 'Tomografia de Abdome' },
        ]),
      })),
    })),
    __setRequest: (req: any) => {
      currentRequest = structuredClone(req);
    },
    __getRequest: () => currentRequest,
    __insertedStatusHistory: insertedStatusHistory,
    __insertedPatientHistory: insertedPatientHistory,
    __insertedRequests: insertedRequests,
    __insertedAttachments: insertedAttachments,
    __deleteCalls: deleteCalls,
    __updateCalls: updateCalls,
  };

  return db;
}

describe('RegulationService (Devolução granular & Anamnese cross-unit)', () => {
  let service: RegulationService;
  let mockDb: ReturnType<typeof createRegulationMockDb>;
  let mockStorageService: { uploadFile: jest.Mock };
  let mockEventsGateway: { server: { emit: jest.Mock } };

  const regulatorUser = {
    id: 'user-reg-1',
    name: 'Dr. Regulador',
    email: 'regulador@saude.gov.br',
    isMunicipalRegulator: true,
    activeProfileName: 'Regulador (Central de Regulação)',
    permissions: ['admin:access', 'regulation-operator:evaluate'],
  };

  const solicitorUser = {
    id: 'user-sol-1',
    name: 'Maria UBS',
    email: 'maria@ubs.gov.br',
    phone: '(83) 99999-0000',
    healthCenterId: 'hc-1',
    activeHealthCenterId: 'hc-1',
    linkedHealthCenterIds: ['hc-1'],
    activeProfileName: 'Solicitante (UBS)',
    permissions: ['regulation-solicitor:write', 'regulation-solicitor:read'],
  };

  beforeEach(() => {
    mockDb = createRegulationMockDb();
    mockStorageService = {
      uploadFile: jest.fn(async (file: any) => `https://drive.google.com/${file.originalname}`),
    };
    mockEventsGateway = { server: { emit: jest.fn() } };
    service = new RegulationService(
      mockDb as any,
      mockStorageService as any,
      mockEventsGateway as any,
    );
  });

  describe('evaluateRequest (DEVOLVER)', () => {
    it('exige ao menos 1 campo editável selecionado ao devolver solicitação', async () => {
      await expect(
        service.evaluateRequest(
          'req-1',
          'DEVOLVER',
          'Justificativa insuficiente para regulação.',
          undefined,
          regulatorUser,
          undefined,
          [],
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('salva returnEditableFields na solicitação e editableFields no histórico de status', async () => {
      await service.evaluateRequest(
        'req-1',
        'DEVOLVER',
        'Favor corrigir o CID-10 e anexar o laudo.',
        undefined,
        regulatorUser,
        undefined,
        ['CID10', 'ATTACHMENTS', 'INVALID_FIELD'],
      );

      expect(mockDb.__getRequest().status).toBe('DEVOLVIDA');
      expect(mockDb.__getRequest().returnEditableFields).toEqual(['CID10', 'ATTACHMENTS']);
      expect(mockDb.__insertedStatusHistory[0]).toEqual(
        expect.objectContaining({
          newStatus: 'DEVOLVIDA',
          editableFields: ['CID10', 'ATTACHMENTS'],
        }),
      );
    });
  });

  describe('resubmitReturnedRequest (edição granular pelo solicitante)', () => {
    it('exige justificativa das alterações e correções no reenvio', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'DEVOLVIDA',
          returnEditableFields: ['CID10'],
        }),
      );

      await expect(
        service.resubmitReturnedRequest('req-1', { cid10: 'I11' }, [], solicitorUser),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejeita com ForbiddenException quando solicitante tenta alterar campo não liberado', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'DEVOLVIDA',
          returnEditableFields: ['CLINICAL_JUSTIFICATION'],
        }),
      );

      await expect(
        service.resubmitReturnedRequest(
          'req-1',
          {
            cid10: 'E11',
            clinicalJustification: 'Nova justificativa clínica detalhada.',
            justification: 'Correção realizada pelo solicitante.',
          },
          [],
          solicitorUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('permite editar apenas o campo indicado, retorna status para PENDENTE_REGULACAO e limpa returnEditableFields', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'DEVOLVIDA',
          returnEditableFields: ['CID10'],
        }),
      );

      await service.resubmitReturnedRequest(
        'req-1',
        {
          cid10: 'I11',
          justification: 'CID-10 corrigido conforme orientação médica.',
        },
        [],
        solicitorUser,
      );

      expect(mockDb.__getRequest().cid10).toBe('I11');
      expect(mockDb.__getRequest().status).toBe('PENDENTE_REGULACAO');
      expect(mockDb.__getRequest().returnEditableFields).toEqual([]);
      expect(mockDb.__insertedStatusHistory[0]).toEqual(
        expect.objectContaining({
          previousStatus: 'DEVOLVIDA',
          newStatus: 'PENDENTE_REGULACAO',
        }),
      );
    });

    it('permite remover anexo selecionado e adicionar novo anexo quando ATTACHMENTS estiver liberado', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'DEVOLVIDA',
          returnEditableFields: ['ATTACHMENTS'],
        }),
      );

      const newFile = {
        originalname: 'laudo-atualizado.pdf',
        mimetype: 'application/pdf',
        buffer: Buffer.from('pdf-content'),
      } as Express.Multer.File;

      await service.resubmitReturnedRequest(
        'req-1',
        {
          removeAttachmentIds: JSON.stringify(['att-1']),
          justification: 'Substituído exame ilegível pelo laudo atualizado.',
        },
        [newFile],
        solicitorUser,
      );

      expect(mockDb.__deleteCalls).toHaveLength(1);
      expect(mockStorageService.uploadFile).toHaveBeenCalledTimes(1);
      expect(mockDb.__insertedAttachments).toHaveLength(1);
      expect(mockDb.__getRequest().status).toBe('PENDENTE_REGULACAO');
    });

    it('aplica fallback legado quando returnEditableFields está vazio em solicitação DEVOLVIDA', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'DEVOLVIDA',
          returnEditableFields: [],
        }),
      );

      // Campo fora do fallback (CID10) continua bloqueado
      await expect(
        service.resubmitReturnedRequest(
          'req-1',
          { cid10: 'E11', justification: 'Tentativa de editar campo bloqueado.' },
          [],
          solicitorUser,
        ),
      ).rejects.toThrow(ForbiddenException);

      // Campo do fallback (CLINICAL_JUSTIFICATION) é aceito
      await service.resubmitReturnedRequest(
        'req-1',
        {
          clinicalJustification: 'Justificativa revisada no fluxo legado.',
          justification: 'Justificativa atualizada com dados clínicos.',
        },
        [],
        solicitorUser,
      );

      expect(mockDb.__getRequest().status).toBe('PENDENTE_REGULACAO');
    });

    it('atualiza anamnese e grava histórico do paciente quando ANAMNESIS estiver liberado', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'DEVOLVIDA',
          returnEditableFields: ['ANAMNESIS'],
        }),
      );

      await service.resubmitReturnedRequest(
        'req-1',
        {
          anamnesis: JSON.stringify({
            isHypertensive: true,
            allergies: 'Dipirona',
          }),
          justification: 'Anamnese atualizada com alergia medicamentosa.',
        },
        [],
        solicitorUser,
      );

      expect(mockDb.__insertedPatientHistory).toHaveLength(1);
      expect(mockDb.__insertedPatientHistory[0]).toEqual(
        expect.objectContaining({
          patientId: 'patient-1',
          origin: 'REGULATION_RESUBMIT',
          editedByUserId: 'user-sol-1',
          editedByEmail: 'maria@ubs.gov.br',
        }),
      );
    });

    it('permite editar toda a lista groupProcedures quando PROCEDURE está liberado e bloqueia quando não está', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'DEVOLVIDA',
          type: 'EXAME',
          procedureGroupId: 'grp-tc',
          procedureId: 'proc-tc-1',
          groupProcedures: [
            { procedureId: 'proc-tc-1', code: '0206010079', name: 'Tomografia de Crânio' },
            { procedureId: 'proc-tc-2', code: '0206020031', name: 'Tomografia de Tórax' },
          ],
          returnEditableFields: ['CID10'],
        }),
      );

      // Tentativa de alterar groupProcedures sem PROCEDURE liberado -> ForbiddenException
      await expect(
        service.resubmitReturnedRequest(
          'req-1',
          {
            groupProcedures: JSON.stringify([{ procedureId: 'proc-tc-3', code: '', name: '' }]),
            justification: 'Tentando alterar exames do grupo sem liberação.',
          },
          [],
          solicitorUser,
        ),
      ).rejects.toThrow(ForbiddenException);

      // Com PROCEDURE liberado -> permite alterar lista completa do grupo
      mockDb.__setRequest(
        createMockRequest({
          status: 'DEVOLVIDA',
          type: 'EXAME',
          procedureGroupId: 'grp-tc',
          procedureId: 'proc-tc-1',
          groupProcedures: [
            { procedureId: 'proc-tc-1', code: '0206010079', name: 'Tomografia de Crânio' },
            { procedureId: 'proc-tc-2', code: '0206020031', name: 'Tomografia de Tórax' },
          ],
          returnEditableFields: ['PROCEDURE'],
        }),
      );

      await service.resubmitReturnedRequest(
        'req-1',
        {
          type: 'EXAME',
          procedureGroupId: 'grp-tc',
          groupProcedures: JSON.stringify([
            { procedureId: 'proc-tc-2', code: '', name: '' },
            { procedureId: 'proc-tc-3', code: '', name: '' },
          ]),
          justification: 'Removida TC de Crânio e incluída TC de Abdome conforme solicitação.',
        },
        [],
        solicitorUser,
      );

      expect(mockDb.__getRequest().procedureId).toBe('proc-tc-2');
      expect(mockDb.__getRequest().groupProcedures).toEqual([
        { procedureId: 'proc-tc-2', code: '0206020031', name: 'Tomografia de Tórax' },
        { procedureId: 'proc-tc-3', code: '0206030010', name: 'Tomografia de Abdome' },
      ]);
      expect(mockDb.__getRequest().status).toBe('PENDENTE_REGULACAO');
    });
  });

  describe('createRequest (anamnese em paciente de outra UBS do município)', () => {
    it('permite Solicitante alterar anamnese de paciente vinculado a outra UBS e grava patient_edit_history', async () => {
      mockDb.__setRequest(
        createMockRequest({
          patient: {
            id: 'patient-other-ubs',
            name: 'Paciente Outra UBS',
            birthDate: '1985-04-20',
            healthCenterId: 'hc-other-municipal',
            patientAnamnesis: {
              id: 'anam-2',
              patientId: 'patient-other-ubs',
              isHypertensive: false,
              isDiabetic: false,
              otherDiseases: null,
              isOncological: false,
              oncologicalStage: null,
              allergies: null,
              isPcd: false,
              pcdDescription: null,
              continuousMedications: [],
            },
          },
        }),
      );

      await service.createRequest(
        {
          patientId: 'patient-other-ubs',
          type: 'CONSULTA',
          priority: 'NORMAL',
          cid10: 'I10',
          clinicalJustification: 'Paciente encaminhado com histórico de HAS descompensada.',
          anamnesis: JSON.stringify({
            isHypertensive: true,
            isDiabetic: true,
          }),
        },
        [],
        solicitorUser,
      );

      expect(mockDb.__insertedRequests.length).toBeGreaterThanOrEqual(1);
      expect(mockDb.__insertedPatientHistory).toHaveLength(1);
      expect(mockDb.__insertedPatientHistory[0]).toEqual(
        expect.objectContaining({
          patientId: 'patient-other-ubs',
          origin: 'REGULATION_CREATE',
          editedByUserId: 'user-sol-1',
          editedByName: 'Maria UBS',
          editedByEmail: 'maria@ubs.gov.br',
          editedByPhone: '(83) 99999-0000',
        }),
      );
    });

    it('cria UMA única solicitação com groupProcedures quando EXAME possui múltiplos exames no grupo', async () => {
      await service.createRequest(
        {
          patientId: 'patient-1',
          type: 'EXAME',
          priority: 'PRIORITARIO',
          procedureGroupId: 'grp-tc',
          procedureId: 'proc-tc-1',
          procedureIds: JSON.stringify(['proc-tc-1', 'proc-tc-2']),
          cid10: 'R07.4 - Dor torácica',
          clinicalJustification: 'Investigação de coluna torácica e tórax sem contraste.',
        },
        [],
        solicitorUser,
      );

      expect(mockDb.__insertedRequests).toHaveLength(1);
      const created = mockDb.__insertedRequests[0];
      expect(created.protocolNumber).toMatch(/^SOL-\d{6}-\d{4}$/);
      expect(created.protocolNumber).not.toContain('/');
      expect(created.type).toBe('EXAME');
      expect(created.procedureGroupId).toBe('grp-tc');
      expect(created.procedureId).toBe('proc-tc-1');
      expect(created.groupProcedures).toEqual([
        { procedureId: 'proc-tc-1', code: '0206010079', name: 'Tomografia de Crânio' },
        { procedureId: 'proc-tc-2', code: '0206020031', name: 'Tomografia de Tórax' },
      ]);
      expect(mockDb.__insertedStatusHistory).toHaveLength(1);
      expect(mockEventsGateway.server.emit).toHaveBeenCalledTimes(1);
    });

    it('cria UMA única solicitação com groupProcedures para PROCEDIMENTO com múltiplos itens', async () => {
      await service.createRequest(
        {
          patientId: 'patient-1',
          type: 'PROCEDIMENTO',
          priority: 'ELETIVO',
          procedureGroupId: 'grp-proc',
          procedureIds: ['proc-tc-1', 'proc-tc-2', 'proc-tc-3'],
          cid10: 'M54.5',
          clinicalJustification: 'Múltiplos procedimentos do mesmo grupo.',
        },
        [],
        solicitorUser,
      );

      expect(mockDb.__insertedRequests).toHaveLength(1);
      expect(mockDb.__insertedRequests[0].protocolNumber).toMatch(/^SOL-\d{6}-\d{4}$/);
      expect(mockDb.__insertedRequests[0].groupProcedures).toHaveLength(3);
      expect(mockEventsGateway.server.emit).toHaveBeenCalledTimes(1);
    });

    it('cria solicitações individuais (/01, /02) apenas quando CONSULTA possui múltiplos itens', async () => {
      await service.createRequest(
        {
          patientId: 'patient-1',
          type: 'CONSULTA',
          priority: 'ELETIVO',
          procedureIds: JSON.stringify(['proc-cons-1', 'proc-cons-2']),
          cid10: 'I10',
          clinicalJustification: 'Encaminhamento para duas especialidades distintas.',
        },
        [],
        solicitorUser,
      );

      expect(mockDb.__insertedRequests).toHaveLength(2);
      expect(mockDb.__insertedRequests[0].protocolNumber).toMatch(/^SOL-\d{6}-\d{4}\/01$/);
      expect(mockDb.__insertedRequests[1].protocolNumber).toMatch(/^SOL-\d{6}-\d{4}\/02$/);
      expect(mockDb.__insertedRequests[0].procedureId).toBe('proc-cons-1');
      expect(mockDb.__insertedRequests[1].procedureId).toBe('proc-cons-2');
      expect(mockDb.__insertedRequests[0].groupProcedures).toEqual([]);
      expect(mockDb.__insertedRequests[1].groupProcedures).toEqual([]);
      expect(mockDb.__insertedStatusHistory).toHaveLength(2);
      expect(mockEventsGateway.server.emit).toHaveBeenCalledTimes(2);
    });
  });
});

describe('RegulationService (Fluxos Completos)', () => {
  let service: RegulationService;
  let mockDb: any;
  let mockStorageService: { uploadFile: jest.Mock };
  let mockEventsGateway: { server: { emit: jest.Mock } };
  let mockScopeService: any;

  const adminUser = {
    id: 'admin-1',
    name: 'Admin',
    isMunicipalRegulator: true,
    permissions: ['admin:access'],
  };

  const solicitorUser = {
    id: 'sol-1',
    name: 'Solicitante',
    healthCenterId: 'hc-1',
    linkedHealthCenterIds: ['hc-1'],
    permissions: ['regulation-solicitor:read'],
  };

  beforeEach(() => {
    mockDb = createRegulationMockDb();
    mockDb.execute = jest.fn().mockResolvedValue(undefined);
    mockDb.query.regulationRequests.findMany = jest.fn().mockResolvedValue([]);
    mockDb.query.procedureGroups = {
      findFirst: jest.fn().mockResolvedValue({ id: 'grp-2', name: 'Grupo Imagem' }),
    };
    mockDb.query.specialties = {
      findFirst: jest.fn().mockResolvedValue({ id: 'spec-2', name: 'Cardiologia' }),
    };
    mockDb.query.procedures.findFirst = jest.fn().mockResolvedValue({
      id: 'proc-2',
      code: '0205010032',
      name: 'Ecocardiograma',
      procedureGroupId: 'grp-2',
    });

    mockStorageService = {
      uploadFile: jest.fn(async (file: any) => `id-${file.originalname}`),
    };
    mockEventsGateway = { server: { emit: jest.fn() } };
    mockScopeService = {
      checkRegulatorScope: jest.fn().mockResolvedValue({
        isUnlimited: true,
        targetCenterId: null,
        offeredProcedureIds: [],
        offeredGroupIds: [],
      }),
      assertRegulatorCanManageRequest: jest.fn().mockResolvedValue(undefined),
      getMyScope: jest.fn().mockResolvedValue({ isAdmin: true }),
      findQuotas: jest.fn().mockResolvedValue([{ id: 'q-1' }]),
      createQuota: jest.fn().mockResolvedValue({ id: 'q-new' }),
    };

    service = new RegulationService(
      mockDb as any,
      mockStorageService as any,
      mockEventsGateway as any,
      mockScopeService,
    );
  });

  describe('onModuleInit', () => {
    it('deve executar reconciliação de slots ao iniciar o módulo', async () => {
      await service.onModuleInit();
      expect(mockDb.execute).toHaveBeenCalledTimes(1);
    });

    it('deve capturar erro na reconciliação sem lançar exceção', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      mockDb.execute.mockRejectedValueOnce(new Error('DB offline'));

      await expect(service.onModuleInit()).resolves.toBeUndefined();
      expect(warnSpy).toHaveBeenCalled();
      warnSpy.mockRestore();
    });
  });

  describe('createRequest (validações, anexos e anamnese nova)', () => {
    it('deve rejeitar dados obrigatórios ausentes ou inválidos', async () => {
      await expect(service.createRequest({}, [], solicitorUser)).rejects.toThrow(BadRequestException);
      await expect(
        service.createRequest({ patientId: 'p-1', type: 'INVALIDO' }, [], solicitorUser),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.createRequest({ patientId: 'p-1', type: 'EXAME' }, [], solicitorUser),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.createRequest(
          { patientId: 'p-1', type: 'EXAME', cid10: 'I10', clinicalJustification: 'curt' },
          [],
          solicitorUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve lançar BadRequestException quando nenhuma unidade solicitante é identificada', async () => {
      mockDb.query.healthCenters.findFirst.mockResolvedValueOnce(null);

      await expect(
        service.createRequest(
          {
            patientId: 'p-1',
            type: 'CONSULTA',
            cid10: 'I10',
            clinicalJustification: 'Justificativa válida clínica',
          },
          [],
          { id: 'u-no-hc' },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve fazer upload de anexos, criar anamnese nova e usar fallback de unidade', async () => {
      mockDb.query.patientAnamnesis.findFirst.mockResolvedValueOnce(null);
      const file = {
        originalname: 'pedido.pdf',
        mimetype: 'application/pdf',
        size: 1024,
      } as Express.Multer.File;

      await service.createRequest(
        {
          patientId: 'patient-1',
          type: 'EXAME',
          cid10: 'R51',
          clinicalJustification: 'Cefaleia persistente há 30 dias.',
          clinicalHistory: 'Sem melhora com analgésicos',
          anamnesis: { isHypertensive: true, continuousMedications: ['Losartana'] },
        },
        [file],
        { id: 'sol-1' },
      );

      expect(mockStorageService.uploadFile).toHaveBeenCalledWith(file, 'patient-1');
      expect(mockDb.__insertedAttachments).toHaveLength(1);
    });

    it('deve capturar erro ao sincronizar anamnese sem abortar criação', async () => {
      const errSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);

      await service.createRequest(
        {
          patientId: 'patient-1',
          type: 'CONSULTA',
          cid10: 'I10',
          clinicalJustification: 'Justificativa clínica válida.',
          anamnesis: '{invalid-json',
        },
        [],
        solicitorUser,
      );

      expect(errSpy).toHaveBeenCalled();
      expect(mockDb.__insertedRequests).toHaveLength(1);
      errSpy.mockRestore();
    });
  });

  describe('findRequestsByHealthCenter', () => {
    it('deve listar solicitações com filtros de unidade, status e tipo', async () => {
      mockDb.query.regulationRequests.findMany.mockResolvedValueOnce([{ id: 'req-1' }]);

      const result = await service.findRequestsByHealthCenter('hc-1', {
        status: 'PENDENTE_REGULACAO',
        type: 'EXAME',
      });

      expect(result).toEqual({ data: [{ id: 'req-1' }], total: 1 });
    });

    it('deve listar sem condições quando não há filtros', async () => {
      mockDb.query.regulationRequests.findMany.mockResolvedValueOnce([]);
      const result = await service.findRequestsByHealthCenter(null, {});
      expect(result).toEqual({ data: [], total: 0 });
    });
  });

  describe('resubmitReturnedRequest (erros e campos adicionais)', () => {
    it('deve rejeitar se status não for DEVOLVIDA ou se unidade não estiver vinculada', async () => {
      mockDb.__setRequest(createMockRequest({ status: 'PENDENTE_REGULACAO' }));
      await expect(
        service.resubmitReturnedRequest('req-1', { justification: 'Correção válida' }, [], solicitorUser),
      ).rejects.toThrow(BadRequestException);

      mockDb.__setRequest(
        createMockRequest({ status: 'DEVOLVIDA', requestingHealthCenterId: 'hc-other' }),
      );
      await expect(
        service.resubmitReturnedRequest('req-1', { justification: 'Correção válida' }, [], solicitorUser),
      ).rejects.toThrow(ForbiddenException);
    });

    it('deve validar CID vazio, justificativa clínica curta e permitir PRIORITY/CLINICAL_HISTORY', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'DEVOLVIDA',
          returnEditableFields: ['CID10', 'CLINICAL_JUSTIFICATION', 'PRIORITY', 'CLINICAL_HISTORY'],
        }),
      );

      await expect(
        service.resubmitReturnedRequest(
          'req-1',
          { cid10: '   ', justification: 'Justificativa válida' },
          [],
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.resubmitReturnedRequest(
          'req-1',
          { clinicalJustification: 'abc', justification: 'Justificativa válida' },
          [],
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);

      await service.resubmitReturnedRequest(
        'req-1',
        {
          priority: 'URGENTE',
          clinicalHistory: 'Histórico atualizado',
          justification: 'Atualizado prioridade e histórico',
        },
        [],
        adminUser,
      );

      expect(mockDb.__getRequest().priority).toBe('URGENTE');
      expect(mockDb.__getRequest().status).toBe('PENDENTE_REGULACAO');
    });

    it('deve rejeitar groupProcedures com JSON inválido', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'DEVOLVIDA',
          returnEditableFields: ['PROCEDURE'],
        }),
      );

      await expect(
        service.resubmitReturnedRequest(
          'req-1',
          { groupProcedures: '{broken', justification: 'Tentativa com JSON inválido' },
          [],
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('cancelBySolicitor', () => {
    it('deve validar justificativa e status já encerrado', async () => {
      await expect(service.cancelBySolicitor('req-1', 'abc', solicitorUser)).rejects.toThrow(
        BadRequestException,
      );

      mockDb.__setRequest(createMockRequest({ status: 'CANCELADA' }));
      await expect(
        service.cancelBySolicitor('req-1', 'Paciente desistiu do atendimento', solicitorUser),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve cancelar solicitação ativa e emitir evento', async () => {
      mockDb.__setRequest(createMockRequest({ status: 'PENDENTE_REGULACAO' }));
      const res = await service.cancelBySolicitor(
        'req-1',
        'Paciente realizou exame particular',
        solicitorUser,
      );

      expect(res).toEqual({ message: 'Solicitação cancelada com sucesso' });
      expect(mockDb.__getRequest().status).toBe('CANCELADA');
      expect(mockEventsGateway.server.emit).toHaveBeenCalledWith(
        'regulation_updated',
        expect.objectContaining({ type: 'REQUEST_CANCELLED', status: 'CANCELADA' }),
      );
    });
  });

  describe('findInbox', () => {
    const setupInboxSelectMocks = () => {
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ count: 2 }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([
              {
                total_all: 10,
                to_evaluate: 3,
                to_schedule: 2,
                scheduled: 2,
                returned: 1,
                denied: 2,
              },
            ]),
          }),
        });
    };

    it('deve consultar inbox com todos os filtros, busca com dígitos e ordenação', async () => {
      mockDb.query.regulationRequests.findMany.mockResolvedValueOnce([{ id: 'req-1' }]);
      setupInboxSelectMocks();

      const res = await service.findInbox(
        {
          page: '1',
          limit: '10',
          status: 'PENDENTE_REGULACAO',
          type: 'EXAME',
          priority: 'URGENTE',
          requestingHealthCenterId: 'hc-1',
          executingHealthCenterId: 'hc-2',
          search: '123456',
          sortBy: 'protocolNumber',
          sortOrder: 'asc',
        },
        adminUser,
      );

      expect(res.total).toBe(2);
      expect(res.counts.toEvaluate).toBe(3);
      expect(res.counts.denied).toBe(2);
    });

    it('deve aplicar restrição de escopo para regulador sem unidade e para regulador com procedimentos/grupos', async () => {
      mockScopeService.checkRegulatorScope.mockResolvedValueOnce({
        isUnlimited: false,
        targetCenterId: null,
        offeredProcedureIds: [],
        offeredGroupIds: [],
      });
      setupInboxSelectMocks();
      await service.findInbox({ sortBy: 'priority', sortOrder: 'desc' }, { id: 'reg-no-hc' });

      mockScopeService.checkRegulatorScope.mockResolvedValueOnce({
        isUnlimited: false,
        targetCenterId: 'hc-exec',
        offeredProcedureIds: ['p-1'],
        offeredGroupIds: ['g-1'],
      });
      setupInboxSelectMocks();
      await service.findInbox({ sortBy: 'status', sortOrder: 'asc' }, { id: 'reg-local' });

      mockScopeService.checkRegulatorScope.mockResolvedValueOnce({
        isUnlimited: false,
        targetCenterId: 'hc-exec',
        offeredProcedureIds: [],
        offeredGroupIds: [],
      });
      setupInboxSelectMocks();
      await service.findInbox({ sortBy: 'token', sortOrder: 'desc' }, { id: 'reg-exec-only' });

      expect(mockDb.query.regulationRequests.findMany).toHaveBeenCalledTimes(3);
    });
  });

  describe('evaluateRequest (AUTORIZAR e NEGAR)', () => {
    it('deve rejeitar justificativa curta ou status diferente de PENDENTE_REGULACAO', async () => {
      await expect(
        service.evaluateRequest('req-1', 'AUTORIZAR', 'ok', null, adminUser),
      ).rejects.toThrow(BadRequestException);

      mockDb.__setRequest(createMockRequest({ status: 'AGENDADA' }));
      await expect(
        service.evaluateRequest('req-1', 'AUTORIZAR', 'Justificativa válida', null, adminUser),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve autorizar solicitação calculando score clínico para paciente idoso urgente', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'PENDENTE_REGULACAO',
          priority: 'NORMAL',
          patient: { id: 'p-1', birthDate: '1940-01-01' },
        }),
      );

      await service.evaluateRequest(
        'req-1',
        'AUTORIZAR',
        'Autorizado com prioridade de urgência',
        'URGENTE',
        adminUser,
      );

      expect(mockDb.__getRequest().status).toBe('PENDENTE_AGENDAMENTO');
      expect(mockDb.__updateCalls[0].setPayload.clinicalScore).toBeGreaterThanOrEqual(800);
    });

    it('deve negar solicitação gravando histórico', async () => {
      mockDb.__setRequest(createMockRequest({ status: 'PENDENTE_REGULACAO' }));

      await service.evaluateRequest(
        'req-1',
        'NEGAR',
        'Procedimento não coberto pelo protocolo municipal',
        null,
        adminUser,
      );

      expect(mockDb.__getRequest().status).toBe('NEGADA');
      expect(mockDb.__insertedStatusHistory[0].newStatus).toBe('NEGADA');
    });
  });

  describe('changeProcedure', () => {
    it('deve validar justificativa, destino e status bloqueado', async () => {
      await expect(
        service.changeProcedure('req-1', { justification: 'abc', newProcedureId: 'p-2' }, adminUser),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.changeProcedure('req-1', { justification: 'Justificativa válida' }, adminUser),
      ).rejects.toThrow(BadRequestException);

      mockDb.__setRequest(createMockRequest({ status: 'NEGADA' }));
      await expect(
        service.changeProcedure(
          'req-1',
          { justification: 'Justificativa válida', newProcedureId: 'p-2' },
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve alterar procedimento de solicitação AGENDADA liberando o slot e voltando para PENDENTE_REGULACAO', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'AGENDADA',
          procedure: { id: 'proc-1', code: '0101', name: 'Consulta Antiga' },
          scheduledDate: '2026-06-01',
          scheduledTime: '09:00',
          confirmationToken: 'SB-1234-5678',
        }),
      );

      await service.changeProcedure(
        'req-1',
        {
          newProcedureId: 'proc-2',
          newType: 'EXAME',
          adjustedPriority: 'PRIORITARIO',
          adjustedCid10: 'I11',
          justification: 'Substituído por ecocardiograma conforme revisão médica',
        },
        adminUser,
      );

      expect(mockDb.__getRequest().status).toBe('PENDENTE_REGULACAO');
      expect(mockDb.__getRequest().procedureId).toBe('proc-2');
      expect(mockDb.__insertedStatusHistory[0].justification).toContain('ALTERAÇÃO DE PROCEDIMENTO');
    });

    it('deve suportar alteração para grupo de procedimentos e para especialidade', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'PENDENTE_REGULACAO',
          procedure: null,
          procedureGroup: { id: 'grp-1', name: 'Grupo Antigo' },
        }),
      );

      await service.changeProcedure(
        'req-1',
        { newProcedureGroupId: 'grp-2', justification: 'Alterado para grupo de imagem' },
        adminUser,
      );

      mockDb.__setRequest(
        createMockRequest({
          status: 'PENDENTE_REGULACAO',
          procedure: null,
          procedureGroup: null,
          specialty: { id: 'spec-1', name: 'Clínica Médica' },
        }),
      );

      await service.changeProcedure(
        'req-1',
        { newSpecialtyId: 'spec-2', justification: 'Encaminhado para cardiologia' },
        adminUser,
      );

      expect(mockDb.__insertedStatusHistory).toHaveLength(2);
    });
  });

  describe('scheduleRequest', () => {
    it('deve validar campos obrigatórios, escopo de unidade e status', async () => {
      await expect(service.scheduleRequest('req-1', {}, adminUser)).rejects.toThrow(BadRequestException);
      await expect(
        service.scheduleRequest('req-1', { executingHealthCenterId: 'hc-exec' }, adminUser),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.scheduleRequest(
          'req-1',
          { executingHealthCenterId: 'hc-exec', targetDate: '2026-06-10', justification: 'abc' },
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);

      mockScopeService.checkRegulatorScope.mockResolvedValueOnce({
        isUnlimited: false,
        targetCenterId: 'hc-mine',
        offeredProcedureIds: ['proc-1'],
        offeredGroupIds: [],
      });
      mockDb.__setRequest(createMockRequest({ status: 'PENDENTE_AGENDAMENTO' }));
      await expect(
        service.scheduleRequest(
          'req-1',
          {
            executingHealthCenterId: 'hc-other',
            targetDate: '2026-06-10',
            justification: 'Agendamento manual',
          },
          { id: 'reg-local' },
        ),
      ).rejects.toThrow(ForbiddenException);

      mockDb.__setRequest(createMockRequest({ status: 'PENDENTE_REGULACAO' }));
      await expect(
        service.scheduleRequest(
          'req-1',
          {
            executingHealthCenterId: 'hc-exec',
            targetDate: '2026-06-10',
            justification: 'Agendamento manual',
          },
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve agendar solicitação gerando token único (com retry em colisão) e atualizando cotas', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'PENDENTE_AGENDAMENTO',
          procedureId: 'proc-1',
          procedureGroupId: 'grp-1',
          requestingHealthCenterId: 'hc-1',
        }),
      );
      mockDb.select
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([{ id: 'collision' }]),
          }),
        })
        .mockReturnValueOnce({
          from: jest.fn().mockReturnValue({
            where: jest.fn().mockResolvedValue([]),
          }),
        });

      await service.scheduleRequest(
        'req-1',
        {
          executingHealthCenterId: 'hc-exec',
          targetDate: '2026-06-15',
          targetTime: '10:30',
          quotaId: 'q-1',
          justification: 'Vaga reservada na policlínica',
        },
        adminUser,
      );

      expect(mockDb.__getRequest().status).toBe('AGENDADA');
      expect(mockDb.__insertedStatusHistory[0].newStatus).toBe('AGENDADA');
      expect(mockEventsGateway.server.emit).toHaveBeenCalledWith(
        'regulation_updated',
        expect.objectContaining({ type: 'REQUEST_SCHEDULED' }),
      );
    });
  });

  describe('cancelSchedule', () => {
    it('deve validar justificativa e status AGENDADA', async () => {
      await expect(
        service.cancelSchedule('req-1', { justification: 'abc' }, adminUser),
      ).rejects.toThrow(BadRequestException);

      mockDb.__setRequest(createMockRequest({ status: 'PENDENTE_AGENDAMENTO' }));
      await expect(
        service.cancelSchedule('req-1', { justification: 'Cancelamento válido' }, adminUser),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve cancelar agendamento estornando cotas, liberando slot e retornando para fila quando returnToQueue=true', async () => {
      mockDb.__setRequest(
        createMockRequest({
          status: 'AGENDADA',
          procedureId: 'proc-1',
          procedureGroupId: 'grp-1',
          executingHealthCenterId: 'hc-exec',
          requestingHealthCenterId: 'hc-1',
        }),
      );

      await service.cancelSchedule(
        'req-1',
        { justification: 'Médico ausente na data', returnToQueue: true },
        adminUser,
      );

      expect(mockDb.__getRequest().status).toBe('PENDENTE_AGENDAMENTO');
      expect(mockEventsGateway.server.emit).toHaveBeenCalledWith(
        'schedule_updated',
        expect.objectContaining({ type: 'SLOT_FREED' }),
      );
    });

    it('deve marcar como AGENDAMENTO_CANCELADO quando returnToQueue=false', async () => {
      mockDb.__setRequest(createMockRequest({ status: 'AGENDADA' }));
      await service.cancelSchedule(
        'req-1',
        { justification: 'Paciente não compareceu', returnToQueue: false },
        adminUser,
      );
      expect(mockDb.__getRequest().status).toBe('AGENDAMENTO_CANCELADO');
    });
  });

  describe('validateToken', () => {
    it('deve validar token vazio, inexistente e status diferente de AGENDADA', async () => {
      await expect(service.validateToken('   ', 'hc-exec', adminUser)).rejects.toThrow(
        BadRequestException,
      );

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([]),
        }),
      });
      await expect(service.validateToken('SB-0000-0000', 'hc-exec', adminUser)).rejects.toThrow();

      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'req-1', status: 'CANCELADA' }]),
        }),
      });
      await expect(service.validateToken('SB-1111-2222', 'hc-exec', adminUser)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('deve validar token ativo e emitir evento TOKEN_VALIDATED', async () => {
      mockDb.select.mockReturnValueOnce({
        from: jest.fn().mockReturnValue({
          where: jest.fn().mockResolvedValue([{ id: 'req-1', status: 'AGENDADA' }]),
        }),
      });

      const res = await service.validateToken(' sb-aaaa-bbbb ', 'hc-exec', adminUser);
      expect(res.id).toBe('req-1');
      expect(mockEventsGateway.server.emit).toHaveBeenCalledWith(
        'regulation_updated',
        expect.objectContaining({ type: 'TOKEN_VALIDATED', requestId: 'req-1' }),
      );
    });
  });

  describe('findOne e delegações de escopo/cotas', () => {
    it('deve lançar NotFoundException quando solicitação não existe', async () => {
      mockDb.query.regulationRequests.findFirst.mockResolvedValueOnce(null);
      await expect(service.findOne('missing')).rejects.toThrow();
    });

    it('deve bloquear visualização cross-unit para solicitante sem vínculo e permitir para vinculado', async () => {
      mockDb.__setRequest(
        createMockRequest({
          requestingHealthCenterId: 'hc-other',
          executingHealthCenterId: 'hc-exec-other',
          requestingUserId: 'another-user',
        }),
      );

      await expect(service.findOne('req-1', solicitorUser)).rejects.toThrow(ForbiddenException);
      await expect(service.findOne('req-1', adminUser)).resolves.toBeDefined();
    });

    it('deve delegar getMyScope, findQuotas e createQuota para RegulationScopeService', async () => {
      expect(await service.getMyScope(adminUser, 'hc-1')).toEqual({ isAdmin: true });
      expect(await service.findQuotas({ targetDate: '2026-05-01' })).toEqual([{ id: 'q-1' }]);
      expect(await service.createQuota({ type: 'EXAME' })).toEqual({ id: 'q-new' });
    });
  });
});
