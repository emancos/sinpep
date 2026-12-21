import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { ProcedureGroupsService } from './procedure-groups.service';
import { IntegraSusService } from '../integra-sus/integra-sus.service';

describe('ProcedureGroupsService', () => {
  let service: ProcedureGroupsService;

  const mockDb = {
    query: {
      procedureGroups: { findMany: jest.fn(), findFirst: jest.fn() },
      procedures: { findMany: jest.fn(), findFirst: jest.fn() },
    },
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  };

  const mockIntegraSusService = {
    getGroups: jest.fn(),
    searchSubgroups: jest.fn(),
    getGroupSubgroups: jest.fn(),
    getSubgroupProcedures: jest.fn(),
  };

  const setupInsertChain = (returningResult?: any[]) => {
    const returning = jest.fn().mockResolvedValue(returningResult ?? []);
    const values = jest.fn().mockReturnValue({ returning });
    mockDb.insert.mockReturnValue({ values });
    return { values, returning };
  };

  const setupUpdateChain = (returningResult?: any[]) => {
    const returning = jest.fn().mockResolvedValue(returningResult ?? []);
    const where = jest.fn().mockReturnValue({ returning });
    const set = jest.fn().mockReturnValue({ where });
    mockDb.update.mockReturnValue({ set });
    return { set, where, returning };
  };

  const setupDeleteChain = () => {
    const where = jest.fn().mockResolvedValue(undefined);
    mockDb.delete.mockReturnValue({ where });
    return { where };
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProcedureGroupsService,
        { provide: 'DATABASE_CONNECTION', useValue: mockDb },
        { provide: IntegraSusService, useValue: mockIntegraSusService },
      ],
    }).compile();

    service = module.get<ProcedureGroupsService>(ProcedureGroupsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('findAll', () => {
    it('should return only active groups by default', async () => {
      const groups = [{ id: 'g1', name: 'Consultas', isActive: true }];
      mockDb.query.procedureGroups.findMany.mockResolvedValue(groups);

      const result = await service.findAll();

      expect(result).toEqual(groups);
      expect(mockDb.query.procedureGroups.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.anything(),
        }),
      );
    });

    it('should return all groups when includeInactive is true', async () => {
      const groups = [
        { id: 'g1', name: 'Consultas', isActive: true },
        { id: 'g2', name: 'Inativo', isActive: false },
      ];
      mockDb.query.procedureGroups.findMany.mockResolvedValue(groups);

      const result = await service.findAll(true);

      expect(result).toEqual(groups);
      expect(mockDb.query.procedureGroups.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: undefined,
        }),
      );
    });
  });

  describe('findOne', () => {
    it('should return group when found', async () => {
      const group = { id: 'g1', name: 'Consultas' };
      mockDb.query.procedureGroups.findFirst.mockResolvedValue(group);

      const result = await service.findOne('g1');
      expect(result).toEqual(group);
    });

    it('should throw NotFoundException when group is not found', async () => {
      mockDb.query.procedureGroups.findFirst.mockResolvedValue(null);

      await expect(service.findOne('missing')).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('should create a group with codes provided', async () => {
      const created = { id: 'g1', name: 'Exames', groupCode: '02', subgroupCode: '01' };
      const { values } = setupInsertChain([created]);

      const result = await service.create({ name: 'Exames', groupCode: '02', subgroupCode: '01' });

      expect(result).toEqual(created);
      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Exames',
          groupCode: '02',
          subgroupCode: '01',
        }),
      );
    });

    it('should create a group with null default codes', async () => {
      const created = { id: 'g2', name: 'Sem Codigo', groupCode: null, subgroupCode: null };
      const { values } = setupInsertChain([created]);

      const result = await service.create({ name: 'Sem Codigo' });

      expect(result).toEqual(created);
      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Sem Codigo',
          groupCode: null,
          subgroupCode: null,
        }),
      );
    });
  });

  describe('update', () => {
    it('should update group fields when found', async () => {
      mockDb.query.procedureGroups.findFirst.mockResolvedValue({ id: 'g1', name: 'Old' });
      const updated = { id: 'g1', name: 'New', groupCode: '03', subgroupCode: '02' };
      const { set } = setupUpdateChain([updated]);

      const result = await service.update('g1', { name: 'New', groupCode: '03', subgroupCode: '02' });

      expect(result).toEqual(updated);
      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'New',
          groupCode: '03',
          subgroupCode: '02',
        }),
      );
    });

    it('should leave codes undefined when omitted', async () => {
      mockDb.query.procedureGroups.findFirst.mockResolvedValue({ id: 'g1', name: 'Old' });
      const updated = { id: 'g1', name: 'New' };
      const { set } = setupUpdateChain([updated]);

      const result = await service.update('g1', { name: 'New' });

      expect(result).toEqual(updated);
      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'New',
          groupCode: undefined,
          subgroupCode: undefined,
        }),
      );
    });
  });

  describe('remove', () => {
    it('should remove group and cascade delete linked procedures and dependencies', async () => {
      mockDb.query.procedureGroups.findFirst.mockResolvedValue({ id: 'g1' });
      mockDb.query.procedures.findMany.mockResolvedValue([{ id: 'p1' }, { id: 'p2' }]);
      setupDeleteChain();

      await service.remove('g1');

      // 4 deletes per procedure (2 * 4 = 8) + 1 delete for procedureGroups = 9
      expect(mockDb.delete).toHaveBeenCalledTimes(9);
    });

    it('should remove group directly when no procedures are linked', async () => {
      mockDb.query.procedureGroups.findFirst.mockResolvedValue({ id: 'g1' });
      mockDb.query.procedures.findMany.mockResolvedValue([]);
      setupDeleteChain();

      await service.remove('g1');

      expect(mockDb.delete).toHaveBeenCalledTimes(1);
    });
  });

  describe('toggleActive', () => {
    it('should deactivate group and cascade deactivate linked procedures', async () => {
      mockDb.query.procedureGroups.findFirst.mockResolvedValue({ id: 'g1', isActive: true });
      const updated = { id: 'g1', isActive: false };
      setupUpdateChain([updated]);

      const result = await service.toggleActive('g1');

      expect(result).toEqual(updated);
      // 1st update for procedureGroups, 2nd update for procedures cascade
      expect(mockDb.update).toHaveBeenCalledTimes(2);
    });

    it('should reactivate group without cascading to procedures', async () => {
      mockDb.query.procedureGroups.findFirst.mockResolvedValue({ id: 'g1', isActive: false });
      const updated = { id: 'g1', isActive: true };
      setupUpdateChain([updated]);

      const result = await service.toggleActive('g1');

      expect(result).toEqual(updated);
      expect(mockDb.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('IntegraSUS delegation methods', () => {
    it('should delegate searchSubgroups', async () => {
      mockIntegraSusService.searchSubgroups.mockResolvedValue(['sub1']);
      const res = await service.searchSubgroups('test', '02');
      expect(mockIntegraSusService.searchSubgroups).toHaveBeenCalledWith('test', '02');
      expect(res).toEqual(['sub1']);
    });

    it('should delegate getGroups', async () => {
      mockIntegraSusService.getGroups.mockResolvedValue(['grp1']);
      const res = await service.getGroups('test', true);
      expect(mockIntegraSusService.getGroups).toHaveBeenCalledWith('test', true);
      expect(res).toEqual(['grp1']);
    });

    it('should delegate getGroupSubgroups', async () => {
      mockIntegraSusService.getGroupSubgroups.mockResolvedValue(['sub1']);
      const res = await service.getGroupSubgroups('03', 'med');
      expect(mockIntegraSusService.getGroupSubgroups).toHaveBeenCalledWith('03', 'med');
      expect(res).toEqual(['sub1']);
    });

    it('should delegate getSubgroupProcedures with defaults and custom args', async () => {
      mockIntegraSusService.getSubgroupProcedures.mockResolvedValue([]);
      await service.getSubgroupProcedures('03', '01');
      expect(mockIntegraSusService.getSubgroupProcedures).toHaveBeenCalledWith('03', '01', 1, 200);

      await service.getSubgroupProcedures('03', '01', 2, 50);
      expect(mockIntegraSusService.getSubgroupProcedures).toHaveBeenCalledWith('03', '01', 2, 50);
    });
  });

  describe('importGroupFromIntegraSus', () => {
    it('should import group using subgroupName and import new & existing procedures', async () => {
      const createdGroup = { id: 'g-new', name: '03.01 - CONSULTAS' };
      const returning = jest.fn().mockResolvedValue([createdGroup]);
      const values = jest.fn().mockReturnValue({ returning });
      mockDb.insert.mockReturnValue({ values });
      setupUpdateChain();

      mockIntegraSusService.getSubgroupProcedures.mockResolvedValue([
        // Missing name -> skipped
        { co_procedimento: '000' },
        // Existing procedure with M gender and ages/value
        {
          co_procedimento: '030101001',
          no_procedimento: ' Consulta Medica ',
          nu_idade_minima: 24,
          nu_idade_maxima: 720,
          tp_sexo: 'M',
          vl_sa: 15.5,
        },
        // New procedure with F gender and alternate field names
        {
          codigo: '030101002',
          nome: 'Exame Ginecologico',
          tp_sexo: 'F',
        },
        // New procedure with no code and AMBOS gender
        {
          name: 'Procedimento Sem Codigo',
          tp_sexo: 'I',
        },
      ]);

      mockDb.query.procedures.findFirst
        .mockResolvedValueOnce({ id: 'existing-proc-1', code: '030101001' })
        .mockResolvedValueOnce(null);

      const result = await service.importGroupFromIntegraSus({
        groupCode: '03',
        subgroupCode: '01',
        subgroupName: 'Consultas',
      });

      expect(result).toEqual({ group: createdGroup, importedCount: 3 });
      expect(mockIntegraSusService.getSubgroupProcedures).toHaveBeenCalledWith('03', '01', 1, 300);
      expect(mockDb.update).toHaveBeenCalledTimes(1);
      // 1 insert for group + 2 inserts for new procedures
      expect(mockDb.insert).toHaveBeenCalledTimes(3);
    });

    it('should use fallback name and skip procedure import when autoImportProcedures is false', async () => {
      const createdGroup = { id: 'g-fallback', name: 'SUBGRUPO 04.02' };
      const { values } = setupInsertChain([createdGroup]);

      const result = await service.importGroupFromIntegraSus({
        groupCode: '04',
        subgroupCode: '02',
        autoImportProcedures: false,
      });

      expect(result).toEqual({ group: createdGroup, importedCount: 0 });
      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'SUBGRUPO 04.02',
        }),
      );
      expect(mockIntegraSusService.getSubgroupProcedures).not.toHaveBeenCalled();
    });

    it('should use explicit dto.name when provided', async () => {
      const createdGroup = { id: 'g-named', name: 'MEU GRUPO' };
      const { values } = setupInsertChain([createdGroup]);

      const result = await service.importGroupFromIntegraSus({
        name: ' meu grupo ',
        groupCode: '04',
        subgroupCode: '02',
        autoImportProcedures: false,
      });

      expect(result).toEqual({ group: createdGroup, importedCount: 0 });
      expect(values).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'MEU GRUPO',
        }),
      );
    });
  });
});
