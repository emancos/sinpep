import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { OciCatalogService } from './oci-catalog.service';
import { OCI_CATALOG_35 } from './oci-catalog.data';

describe('OciCatalogService', () => {
  const createMockDb = (selectResponses: any[][] = [], updateReturning: any[] = []) => {
    let callIdx = 0;
    const makeSelectChain = () => {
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
      where: jest.fn(() => updateChain),
      returning: jest.fn(() => Promise.resolve(updateReturning)),
    };

    const insertChain: any = {
      values: jest.fn(() => Promise.resolve([])),
    };

    return {
      select: jest.fn(() => makeSelectChain()),
      insert: jest.fn(() => insertChain),
      update: jest.fn(() => updateChain),
      _insertChain: insertChain,
      _updateChain: updateChain,
    };
  };

  describe('ensureCatalogSeeded', () => {
    it('should skip seeding when definitions already exist', async () => {
      const db = createMockDb([[{ id: 'existing-def' }]]);
      const service = new OciCatalogService(db as any);

      await service.ensureCatalogSeeded();

      expect(db.insert).not.toHaveBeenCalled();
    });

    it('should seed all 35 definitions and their procedures when table is empty', async () => {
      const db = createMockDb([[]]);
      const service = new OciCatalogService(db as any);

      await service.ensureCatalogSeeded();

      const totalProcedures = OCI_CATALOG_35.reduce((acc, item) => acc + item.procedures.length, 0);
      expect(db.insert).toHaveBeenCalledTimes(OCI_CATALOG_35.length + totalProcedures);
    });
  });

  describe('listDefinitions', () => {
    const sampleDefs = [
      {
        id: 'def-1',
        sigtapCode: '0902010018',
        formattedCode: '09.02.01.001-8',
        name: 'OCI AVALIAÇÃO DIAGNÓSTICA EM CARDIOLOGIA',
        specialtyArea: 'CARDIOLOGIA',
        defaultExecutionScope: 'MUNICIPAL',
        isActive: true,
      },
      {
        id: 'def-2',
        sigtapCode: '0903010011',
        formattedCode: '09.03.01.001-1',
        name: 'OCI AVALIAÇÃO INICIAL EM ORTOPEDIA',
        specialtyArea: 'ORTOPEDIA',
        defaultExecutionScope: 'REGIONAL_EXTERNA',
        isActive: true,
      },
      {
        id: 'def-3',
        sigtapCode: '0901010014',
        formattedCode: '09.01.01.001-4',
        name: 'OCI INATIVA',
        specialtyArea: 'ONCOLOGIA',
        defaultExecutionScope: 'REGIONAL_EXTERNA',
        isActive: false,
      },
    ];

    const sampleProcs = [
      {
        id: 'p-1',
        ociDefinitionId: 'def-1',
        name: 'CONSULTA MÉDICA NA ATENÇÃO ESPECIALIZADA',
        category: 'CONSULTA',
        sortOrder: 1,
      },
      {
        id: 'p-2',
        ociDefinitionId: 'def-1',
        name: 'ELETROCARDIOGRAMA',
        category: 'EXAME',
        sortOrder: 2,
      },
    ];

    it('should list only active definitions by default with formatted procedure names', async () => {
      const db = createMockDb([[{ id: 'def-1' }], sampleDefs, sampleProcs]);
      const service = new OciCatalogService(db as any);

      const result = await service.listDefinitions();

      expect(result).toHaveLength(2);
      expect(result[0].procedures).toHaveLength(2);
      expect(result[0].procedures[0].name).toBe('CONSULTA EM CARDIOLOGIA');
      expect(result[1].procedures).toEqual([]);
    });

    it('should include inactive definitions when onlyActive is false', async () => {
      const db = createMockDb([[{ id: 'def-1' }], sampleDefs, sampleProcs]);
      const service = new OciCatalogService(db as any);

      const result = await service.listDefinitions({ onlyActive: false });
      expect(result).toHaveLength(3);
    });

    it('should filter by specialtyArea, scope, and search (name/sigtap/formattedCode)', async () => {
      const db1 = createMockDb([[{ id: 'def-1' }], sampleDefs, sampleProcs]);
      const service1 = new OciCatalogService(db1 as any);
      const bySpecialty = await service1.listDefinitions({ specialtyArea: 'ORTOPEDIA' });
      expect(bySpecialty.map((d) => d.id)).toEqual(['def-2']);

      const db2 = createMockDb([[{ id: 'def-1' }], sampleDefs, sampleProcs]);
      const service2 = new OciCatalogService(db2 as any);
      const byScope = await service2.listDefinitions({ scope: 'MUNICIPAL' });
      expect(byScope.map((d) => d.id)).toEqual(['def-1']);

      const db3 = createMockDb([[{ id: 'def-1' }], sampleDefs, sampleProcs]);
      const service3 = new OciCatalogService(db3 as any);
      const bySearch = await service3.listDefinitions({ search: '09.03.01' });
      expect(bySearch.map((d) => d.id)).toEqual(['def-2']);
    });
  });

  describe('updateDefinitionScope', () => {
    it('should reject non-admin users', async () => {
      const db = createMockDb();
      const service = new OciCatalogService(db as any);

      await expect(
        service.updateDefinitionScope(
          { id: 'u1', activeProfileName: 'Regulador (Central de Regulação)' } as any,
          'def-1',
          { defaultExecutionScope: 'MUNICIPAL' },
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException when definition does not exist', async () => {
      const db = createMockDb([[]]);
      const service = new OciCatalogService(db as any);

      await expect(
        service.updateDefinitionScope(
          { id: 'u1', activeProfileName: 'Administrador' } as any,
          'missing-id',
          { defaultExecutionScope: 'MUNICIPAL' },
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should update scope and isActive for admin with admin:access permission', async () => {
      const updatedRow = {
        id: 'def-1',
        defaultExecutionScope: 'REGIONAL_EXTERNA',
        isActive: false,
      };
      const db = createMockDb([[{ id: 'def-1' }]], [updatedRow]);
      const service = new OciCatalogService(db as any);

      const res = await service.updateDefinitionScope(
        { id: 'u1', permissions: ['admin:access'] } as any,
        'def-1',
        { defaultExecutionScope: 'REGIONAL_EXTERNA', isActive: false },
      );

      expect(res).toEqual(updatedRow);
      expect(db._updateChain.set).toHaveBeenCalledWith(
        expect.objectContaining({
          defaultExecutionScope: 'REGIONAL_EXTERNA',
          isActive: false,
        }),
      );
    });

    it('should update scope without changing isActive when omitted', async () => {
      const updatedRow = { id: 'def-1', defaultExecutionScope: 'MUNICIPAL' };
      const db = createMockDb([[{ id: 'def-1' }]], [updatedRow]);
      const service = new OciCatalogService(db as any);

      const res = await service.updateDefinitionScope(
        { id: 'u1', activeProfileName: 'Administrador' } as any,
        'def-1',
        { defaultExecutionScope: 'MUNICIPAL' },
      );

      expect(res).toEqual(updatedRow);
      const setArg = db._updateChain.set.mock.calls[0][0];
      expect(setArg.isActive).toBeUndefined();
    });
  });
});
