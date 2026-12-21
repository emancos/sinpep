import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { RegulationScopeService } from './regulation-scope.service';
import { DATABASE_CONNECTION } from '../database/database.constants';

describe('RegulationScopeService', () => {
  let service: RegulationScopeService;
  let mockDb: any;

  beforeEach(async () => {
    mockDb = {
      query: {
        healthCenterProcedures: { findMany: jest.fn().mockResolvedValue([]) },
        healthCenterProcedureGroups: { findMany: jest.fn().mockResolvedValue([]) },
        healthCenters: { findFirst: jest.fn().mockResolvedValue(null) },
        regulationQuotas: { findMany: jest.fn().mockResolvedValue([]) },
      },
      insert: jest.fn().mockReturnValue({
        values: jest.fn().mockReturnValue({
          returning: jest.fn().mockResolvedValue([]),
        }),
      }),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RegulationScopeService,
        { provide: DATABASE_CONNECTION, useValue: mockDb },
      ],
    }).compile();

    service = module.get<RegulationScopeService>(RegulationScopeService);
  });

  describe('checkRegulatorScope', () => {
    it('deve retornar escopo vazio quando usuário for null ou undefined', async () => {
      const result = await service.checkRegulatorScope(null);
      expect(result).toEqual({
        isUnlimited: false,
        targetCenterId: null,
        offeredProcedureIds: [],
        offeredGroupIds: [],
      });
    });

    it('deve retornar escopo ilimitado para Administrador por profile.name', async () => {
      const result = await service.checkRegulatorScope({
        profile: { name: 'Administrador' },
      });
      expect(result.isUnlimited).toBe(true);
    });

    it('deve retornar escopo ilimitado para usuário com permissão admin:access no profile', async () => {
      const result = await service.checkRegulatorScope({
        profile: {
          name: 'Gestor',
          profilePermissions: [{ permission: { name: 'admin:access' } }],
        },
      });
      expect(result.isUnlimited).toBe(true);
    });

    it('deve retornar escopo ilimitado para usuário com Administrador ou admin:access em userProfiles', async () => {
      const resByName = await service.checkRegulatorScope({
        userProfiles: [{ profile: { name: 'Administrador' } }],
      });
      expect(resByName.isUnlimited).toBe(true);

      const resByPerm = await service.checkRegulatorScope({
        userProfiles: [
          {
            profile: {
              name: 'Custom',
              profilePermissions: [{ permission: { name: 'admin:access' } }],
            },
          },
        ],
      });
      expect(resByPerm.isUnlimited).toBe(true);
    });

    it('deve retornar escopo ilimitado para regulador municipal', async () => {
      const result = await service.checkRegulatorScope({ isMunicipalRegulator: true });
      expect(result.isUnlimited).toBe(true);
    });

    it('deve retornar escopo vazio se usuário não tiver unidade ativa vinculada', async () => {
      const result = await service.checkRegulatorScope({ id: 'u-1' });
      expect(result).toEqual({
        isUnlimited: false,
        targetCenterId: null,
        offeredProcedureIds: [],
        offeredGroupIds: [],
      });
    });

    it('deve buscar procedimentos e grupos ofertados pela unidade ativa', async () => {
      mockDb.query.healthCenterProcedures.findMany.mockResolvedValueOnce([
        { procedureId: 'p-1' },
        { procedureId: 'p-2' },
      ]);
      mockDb.query.healthCenterProcedureGroups.findMany.mockResolvedValueOnce([
        { procedureGroupId: 'g-1' },
      ]);

      const result = await service.checkRegulatorScope(
        { id: 'u-1', healthCenterId: 'hc-fallback' },
        'hc-active',
      );

      expect(result).toEqual({
        isUnlimited: false,
        targetCenterId: 'hc-active',
        offeredProcedureIds: ['p-1', 'p-2'],
        offeredGroupIds: ['g-1'],
      });
    });

    it('deve usar activeHealthCenterId ou healthCenterId do usuário quando parâmetro não for passado', async () => {
      mockDb.query.healthCenterProcedures.findMany.mockResolvedValueOnce([{ procedureId: 'p-1' }]);
      mockDb.query.healthCenterProcedureGroups.findMany.mockResolvedValueOnce([]);

      const result = await service.checkRegulatorScope({
        id: 'u-1',
        activeHealthCenterId: 'hc-user-active',
      });
      expect(result.targetCenterId).toBe('hc-user-active');
    });
  });

  describe('assertRegulatorCanManageRequest', () => {
    it('deve permitir acesso imediatamente para escopo ilimitado', async () => {
      await expect(
        service.assertRegulatorCanManageRequest({}, { isMunicipalRegulator: true }),
      ).resolves.toBeUndefined();
    });

    it('deve lançar ForbiddenException quando usuário não possui unidade ativa', async () => {
      await expect(
        service.assertRegulatorCanManageRequest({ procedureId: 'p-1' }, { id: 'u-1' }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('deve permitir se a unidade for a executante da solicitação', async () => {
      mockDb.query.healthCenterProcedures.findMany.mockResolvedValueOnce([]);
      mockDb.query.healthCenterProcedureGroups.findMany.mockResolvedValueOnce([]);

      await expect(
        service.assertRegulatorCanManageRequest(
          { executingHealthCenterId: 'hc-1', procedureId: 'p-other' },
          { id: 'u-1', healthCenterId: 'hc-1' },
        ),
      ).resolves.toBeUndefined();
    });

    it('deve permitir se o procedimento for ofertado pela unidade', async () => {
      mockDb.query.healthCenterProcedures.findMany.mockResolvedValueOnce([{ procedureId: 'p-1' }]);
      mockDb.query.healthCenterProcedureGroups.findMany.mockResolvedValueOnce([]);

      await expect(
        service.assertRegulatorCanManageRequest(
          { procedureId: 'p-1' },
          { id: 'u-1', healthCenterId: 'hc-1' },
        ),
      ).resolves.toBeUndefined();
    });

    it('deve permitir se o grupo de procedimento for ofertado pela unidade', async () => {
      mockDb.query.healthCenterProcedures.findMany.mockResolvedValueOnce([]);
      mockDb.query.healthCenterProcedureGroups.findMany.mockResolvedValueOnce([
        { procedureGroupId: 'g-1' },
      ]);

      await expect(
        service.assertRegulatorCanManageRequest(
          { procedureGroupId: 'g-1' },
          { id: 'u-1', healthCenterId: 'hc-1' },
        ),
      ).resolves.toBeUndefined();
    });

    it('deve lançar ForbiddenException quando nem executante, nem procedimento, nem grupo batem', async () => {
      mockDb.query.healthCenterProcedures.findMany.mockResolvedValueOnce([{ procedureId: 'p-1' }]);
      mockDb.query.healthCenterProcedureGroups.findMany.mockResolvedValueOnce([
        { procedureGroupId: 'g-1' },
      ]);

      await expect(
        service.assertRegulatorCanManageRequest(
          { executingHealthCenterId: 'hc-2', procedureId: 'p-2', procedureGroupId: 'g-2' },
          { id: 'u-1', healthCenterId: 'hc-1' },
        ),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('getMyScope', () => {
    it('deve retornar escopo sem unidade ativa quando usuário não tem centro vinculado', async () => {
      const result = await service.getMyScope({
        isMunicipalRegulator: true,
        profile: { name: 'Administrador' },
      });

      expect(result).toEqual({
        isMunicipalRegulator: true,
        isAdmin: true,
        activeHealthCenter: null,
        offeredProceduresCount: 0,
        offeredProcedureGroupsCount: 0,
      });
    });

    it('deve carregar dados da unidade ativa e contagens de procedimentos/grupos', async () => {
      mockDb.query.healthCenters.findFirst.mockResolvedValueOnce({
        id: 'hc-1',
        name: 'Policlínica Central',
        cnes: '1234567',
      });
      mockDb.query.healthCenterProcedures.findMany.mockResolvedValueOnce([
        { procedureId: 'p-1' },
        { procedureId: 'p-2' },
      ]);
      mockDb.query.healthCenterProcedureGroups.findMany.mockResolvedValueOnce([
        { procedureGroupId: 'g-1' },
      ]);

      const result = await service.getMyScope(
        {
          isMunicipalRegulator: false,
          userProfiles: [
            {
              profile: {
                name: 'Regulador',
                profilePermissions: [{ permission: { name: 'admin:access' } }],
              },
            },
          ],
          healthCenterId: 'hc-1',
        },
        undefined,
      );

      expect(result).toEqual({
        isMunicipalRegulator: false,
        isAdmin: true,
        activeHealthCenter: { id: 'hc-1', name: 'Policlínica Central', cnes: '1234567' },
        offeredProceduresCount: 2,
        offeredProcedureGroupsCount: 1,
      });
    });

    it('deve retornar activeHealthCenter null se unidade informada não existir no banco', async () => {
      mockDb.query.healthCenters.findFirst.mockResolvedValueOnce(undefined);
      mockDb.query.healthCenterProcedures.findMany.mockResolvedValueOnce([]);
      mockDb.query.healthCenterProcedureGroups.findMany.mockResolvedValueOnce([]);

      const result = await service.getMyScope({ id: 'u-1' }, 'hc-missing');
      expect(result.activeHealthCenter).toBeNull();
      expect(result.offeredProceduresCount).toBe(0);
    });
  });

  describe('findQuotas', () => {
    it('deve listar cotas sem filtros quando query estiver vazia', async () => {
      mockDb.query.regulationQuotas.findMany.mockResolvedValueOnce([{ id: 'q-1' }]);
      const result = await service.findQuotas({});
      expect(result).toEqual([{ id: 'q-1' }]);
      expect(mockDb.query.regulationQuotas.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: undefined }),
      );
    });

    it('deve aplicar filtros de unidade executante e data alvo', async () => {
      mockDb.query.regulationQuotas.findMany.mockResolvedValueOnce([{ id: 'q-2' }]);
      const result = await service.findQuotas({
        executingHealthCenterId: 'hc-1',
        targetDate: '2026-05-01',
      });
      expect(result).toEqual([{ id: 'q-2' }]);
      expect(mockDb.query.regulationQuotas.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.anything() }),
      );
    });
  });

  describe('createQuota', () => {
    it('deve validar campos obrigatórios', async () => {
      await expect(service.createQuota({})).rejects.toThrow(BadRequestException);
      await expect(service.createQuota({ executingHealthCenterId: 'hc-1' })).rejects.toThrow(
        BadRequestException,
      );
      await expect(
        service.createQuota({ executingHealthCenterId: 'hc-1', type: 'EXAME' }),
      ).rejects.toThrow(BadRequestException);
      await expect(
        service.createQuota({
          executingHealthCenterId: 'hc-1',
          type: 'EXAME',
          targetDate: '2026-05-01',
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('deve criar cota com valores padrão quando campos opcionais não são enviados', async () => {
      const created = { id: 'q-new', executingHealthCenterId: 'hc-1', totalSlots: 10 };
      const returningMock = jest.fn().mockResolvedValueOnce([created]);
      const valuesMock = jest.fn().mockReturnValueOnce({ returning: returningMock });
      mockDb.insert.mockReturnValueOnce({ values: valuesMock });

      const result = await service.createQuota({
        executingHealthCenterId: 'hc-1',
        type: 'CONSULTA',
        targetDate: '2026-05-01',
        startTime: '08:00',
      });

      expect(result).toEqual(created);
      expect(valuesMock).toHaveBeenCalledWith(
        expect.objectContaining({
          executingHealthCenterId: 'hc-1',
          type: 'CONSULTA',
          specialtyId: null,
          procedureId: null,
          doctorId: null,
          endTime: null,
          intervalMinutes: 20,
          totalSlots: 10,
          reservedSlots: 0,
          isActive: true,
        }),
      );
    });

    it('deve criar cota respeitando campos opcionais enviados', async () => {
      const created = { id: 'q-custom', totalSlots: 25 };
      const returningMock = jest.fn().mockResolvedValueOnce([created]);
      const valuesMock = jest.fn().mockReturnValueOnce({ returning: returningMock });
      mockDb.insert.mockReturnValueOnce({ values: valuesMock });

      const result = await service.createQuota({
        executingHealthCenterId: 'hc-1',
        type: 'EXAME',
        specialtyId: 'spec-1',
        procedureId: 'proc-1',
        doctorId: 'doc-1',
        targetDate: '2026-05-02',
        startTime: '07:00',
        endTime: '12:00',
        intervalMinutes: 15,
        totalSlots: 25,
      });

      expect(result).toEqual(created);
      expect(valuesMock).toHaveBeenCalledWith(
        expect.objectContaining({
          specialtyId: 'spec-1',
          procedureId: 'proc-1',
          doctorId: 'doc-1',
          endTime: '12:00',
          intervalMinutes: 15,
          totalSlots: 25,
        }),
      );
    });
  });
});
