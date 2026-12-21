import { Test, TestingModule } from '@nestjs/testing';
import { ProcedureGroupsController } from './procedure-groups.controller';
import { ProcedureGroupsService } from './procedure-groups.service';

describe('ProcedureGroupsController', () => {
  let controller: ProcedureGroupsController;

  const mockProcedureGroupsService = {
    findAll: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    toggleActive: jest.fn(),
    searchSubgroups: jest.fn(),
    getGroups: jest.fn(),
    getGroupSubgroups: jest.fn(),
    getSubgroupProcedures: jest.fn(),
    importGroupFromIntegraSus: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ProcedureGroupsController],
      providers: [
        {
          provide: ProcedureGroupsService,
          useValue: mockProcedureGroupsService,
        },
      ],
    }).compile();

    controller = module.get<ProcedureGroupsController>(
      ProcedureGroupsController,
    );
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('should search subgroups via integra-sus', async () => {
    mockProcedureGroupsService.searchSubgroups.mockResolvedValue([{ code: '01' }]);
    const result = await controller.searchSubgroups('consulta', '03');
    expect(mockProcedureGroupsService.searchSubgroups).toHaveBeenCalledWith('consulta', '03');
    expect(result).toEqual([{ code: '01' }]);
  });

  it('should get groups with arvore boolean conversion', async () => {
    mockProcedureGroupsService.getGroups.mockResolvedValue([]);
    await controller.getGroups('clinica', 'true');
    expect(mockProcedureGroupsService.getGroups).toHaveBeenCalledWith('clinica', true);

    await controller.getGroups('clinica', undefined);
    expect(mockProcedureGroupsService.getGroups).toHaveBeenCalledWith('clinica', false);
  });

  it('should get group subgroups', async () => {
    mockProcedureGroupsService.getGroupSubgroups.mockResolvedValue([]);
    await controller.getGroupSubgroups('03', 'medica');
    expect(mockProcedureGroupsService.getGroupSubgroups).toHaveBeenCalledWith('03', 'medica');
  });

  it('should get subgroup procedures with default and custom pagination', async () => {
    mockProcedureGroupsService.getSubgroupProcedures.mockResolvedValue([]);
    await controller.getSubgroupProcedures('03', '01');
    expect(mockProcedureGroupsService.getSubgroupProcedures).toHaveBeenCalledWith('03', '01', 1, 200);

    await controller.getSubgroupProcedures('03', '01', '2', '50');
    expect(mockProcedureGroupsService.getSubgroupProcedures).toHaveBeenCalledWith('03', '01', 2, 50);
  });

  it('should import group from integra-sus', async () => {
    const dto = { groupCode: '03', subgroupCode: '01', subgroupName: 'Consultas' };
    mockProcedureGroupsService.importGroupFromIntegraSus.mockResolvedValue({ group: { id: 'g1' }, importedCount: 5 });
    const result = await controller.importIntegraSus(dto);
    expect(mockProcedureGroupsService.importGroupFromIntegraSus).toHaveBeenCalledWith(dto);
    expect(result).toEqual({ group: { id: 'g1' }, importedCount: 5 });
  });

  it('should create a procedure group', async () => {
    const dto = { name: 'Exames', groupCode: '02', subgroupCode: '02' };
    mockProcedureGroupsService.create.mockResolvedValue({ id: 'g1', ...dto });
    const result = await controller.create(dto);
    expect(mockProcedureGroupsService.create).toHaveBeenCalledWith(dto);
    expect(result).toEqual({ id: 'g1', ...dto });
  });

  it('should findAll with includeInactive conversion', async () => {
    mockProcedureGroupsService.findAll.mockResolvedValue([]);
    await controller.findAll('true');
    expect(mockProcedureGroupsService.findAll).toHaveBeenCalledWith(true);

    await controller.findAll(undefined);
    expect(mockProcedureGroupsService.findAll).toHaveBeenCalledWith(false);
  });

  it('should findOne by id', async () => {
    mockProcedureGroupsService.findOne.mockResolvedValue({ id: 'g1' });
    const result = await controller.findOne('g1');
    expect(mockProcedureGroupsService.findOne).toHaveBeenCalledWith('g1');
    expect(result).toEqual({ id: 'g1' });
  });

  it('should update by id', async () => {
    const dto = { name: 'Exames Updated' };
    mockProcedureGroupsService.update.mockResolvedValue({ id: 'g1', ...dto });
    const result = await controller.update('g1', dto);
    expect(mockProcedureGroupsService.update).toHaveBeenCalledWith('g1', dto);
    expect(result).toEqual({ id: 'g1', ...dto });
  });

  it('should remove by id', async () => {
    mockProcedureGroupsService.remove.mockResolvedValue(undefined);
    await controller.remove('g1');
    expect(mockProcedureGroupsService.remove).toHaveBeenCalledWith('g1');
  });

  it('should toggleActive by id', async () => {
    mockProcedureGroupsService.toggleActive.mockResolvedValue({ id: 'g1', isActive: false });
    const result = await controller.toggleActive('g1');
    expect(mockProcedureGroupsService.toggleActive).toHaveBeenCalledWith('g1');
    expect(result).toEqual({ id: 'g1', isActive: false });
  });
});
