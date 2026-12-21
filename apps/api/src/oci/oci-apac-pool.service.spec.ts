import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { OciApacPoolService } from './oci-apac-pool.service';

describe('OciApacPoolService', () => {
  const createMockDb = (selectResponses: any[][] = [], executeResult: any = { rows: [] }) => {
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
      where: jest.fn(() => Promise.resolve([])),
    };

    const insertChain: any = {
      values: jest.fn(() => insertChain),
      onConflictDoNothing: jest.fn(() => Promise.resolve([])),
      then: (resolve: any) => resolve([]),
    };

    return {
      select: jest.fn(() => makeSelectChain()),
      insert: jest.fn(() => insertChain),
      update: jest.fn(() => updateChain),
      execute: jest.fn(() =>
        executeResult instanceof Error ? Promise.reject(executeResult) : Promise.resolve(executeResult),
      ),
      _updateChain: updateChain,
      _insertChain: insertChain,
    };
  };

  const adminUser = { id: 'u-admin', activeProfileName: 'Administrador' } as any;
  const recepUser = { id: 'u-recep', activeProfileName: 'Recepcionista' } as any;

  describe('tryAllocateNextApacNumber', () => {
    it('should allocate next available APAC number and update pool and episode', async () => {
      const db = createMockDb([], { rows: [{ id: 'num-1', apac_number: '252670087701-9' }] });
      const service = new OciApacPoolService(db as any);

      const allocated = await service.tryAllocateNextApacNumber('ep-1', 'u-1');

      expect(allocated).toBe('252670087701-9');
      expect(db.update).toHaveBeenCalledTimes(2);
    });

    it('should return null when no APAC numbers are available', async () => {
      const db = createMockDb([], { rows: [] });
      const service = new OciApacPoolService(db as any);

      const allocated = await service.tryAllocateNextApacNumber('ep-1');
      expect(allocated).toBeNull();
      expect(db.update).not.toHaveBeenCalled();
    });

    it('should return null gracefully if execute throws', async () => {
      const db = createMockDb([], new Error('DB error'));
      const service = new OciApacPoolService(db as any);

      const allocated = await service.tryAllocateNextApacNumber('ep-1');
      expect(allocated).toBeNull();
    });
  });

  describe('releaseApacNumberForEpisode', () => {
    it('should do nothing when oldApacNumber is empty', async () => {
      const db = createMockDb();
      const service = new OciApacPoolService(db as any);

      await service.releaseApacNumberForEpisode('ep-1', null);
      expect(db.update).not.toHaveBeenCalled();
    });

    it('should update pool entry back to DISPONIVEL when oldApacNumber is provided', async () => {
      const db = createMockDb();
      const service = new OciApacPoolService(db as any);

      await service.releaseApacNumberForEpisode('ep-1', ' 252670087701-9 ');
      expect(db.update).toHaveBeenCalledTimes(1);
    });
  });

  describe('assignSpecificApacNumberInternal', () => {
    const ep = { id: 'ep-1', apacNumber: '252670087701-9' } as any;

    it('should reject unauthorized profile', async () => {
      const db = createMockDb();
      const service = new OciApacPoolService(db as any);

      await expect(
        service.assignSpecificApacNumberInternal(recepUser, ep, '252670087702-0'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject blank APAC number', async () => {
      const db = createMockDb();
      const service = new OciApacPoolService(db as any);

      await expect(service.assignSpecificApacNumberInternal(adminUser, ep, '   ')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should reject APAC number already used by another episode', async () => {
      const db = createMockDb([[{ id: 'ep-other', protocolNumber: 'OCI-2026-9999' }]]);
      const service = new OciApacPoolService(db as any);

      await expect(
        service.assignSpecificApacNumberInternal(adminUser, ep, '252670087702-0'),
      ).rejects.toThrow(/já está em uso na OCI OCI-2026-9999/i);
    });

    it('should reject APAC number marked EM_USO in pool for another episode', async () => {
      const db = createMockDb([
        [],
        [{ id: 'pool-2', status: 'EM_USO', episodeId: 'ep-other' }],
      ]);
      const service = new OciApacPoolService(db as any);

      await expect(
        service.assignSpecificApacNumberInternal(adminUser, ep, '252670087702-0'),
      ).rejects.toThrow(/já está vinculado a outra OCI na faixa oficial/i);
    });

    it('should release old APAC number and claim new pool entry', async () => {
      const db = createMockDb([
        [],
        [{ id: 'pool-2', status: 'DISPONIVEL', episodeId: null }],
      ]);
      const service = new OciApacPoolService(db as any);

      const clean = await service.assignSpecificApacNumberInternal(adminUser, ep, ' 252670087702-0 ');

      expect(clean).toBe('252670087702-0');
      expect(db.update).toHaveBeenCalledTimes(2); // release old + mark new EM_USO
    });

    it('should allow manual APAC number not present in pool', async () => {
      const db = createMockDb([[], []]);
      const service = new OciApacPoolService(db as any);

      const clean = await service.assignSpecificApacNumberInternal(
        adminUser,
        { id: 'ep-1', apacNumber: null } as any,
        '252699999999-1',
      );

      expect(clean).toBe('252699999999-1');
      expect(db.update).not.toHaveBeenCalled();
    });
  });

  describe('assignEpisodeApacNumber', () => {
    it('should reject unauthorized profile', async () => {
      const db = createMockDb();
      const service = new OciApacPoolService(db as any);

      await expect(
        service.assignEpisodeApacNumber(recepUser, 'ep-1', {}),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException when episode is missing', async () => {
      const db = createMockDb([[]]);
      const service = new OciApacPoolService(db as any);

      await expect(
        service.assignEpisodeApacNumber(adminUser, 'ep-missing', {}),
      ).rejects.toThrow(NotFoundException);
    });

    it('should reject locked episode', async () => {
      const db = createMockDb([[{ id: 'ep-1', status: 'FATURADA' }]]);
      const service = new OciApacPoolService(db as any);

      await expect(
        service.assignEpisodeApacNumber(adminUser, 'ep-1', { apacNumber: '252670087702-0' }),
      ).rejects.toThrow(/Não é possível alterar o número da APAC/i);
    });

    it('should reject auto-allocation when episode already has an APAC number', async () => {
      const db = createMockDb([[{ id: 'ep-1', status: 'AUTORIZADA', apacNumber: '252670087701-9' }]]);
      const service = new OciApacPoolService(db as any);

      await expect(service.assignEpisodeApacNumber(adminUser, 'ep-1', {})).rejects.toThrow(
        /já possui número de APAC/i,
      );
    });

    it('should auto-allocate next APAC number when dto.apacNumber is empty', async () => {
      const db = createMockDb(
        [[{ id: 'ep-1', status: 'AUTORIZADA', apacNumber: null }]],
        { rows: [{ id: 'num-1', apac_number: '252670087701-9' }] },
      );
      const service = new OciApacPoolService(db as any);

      const res = await service.assignEpisodeApacNumber(adminUser, 'ep-1', {});
      expect(res).toEqual({ episodeId: 'ep-1' });
    });

    it('should throw when auto-allocation finds no available numbers', async () => {
      const db = createMockDb([[{ id: 'ep-1', status: 'AUTORIZADA', apacNumber: null }]], {
        rows: [],
      });
      const service = new OciApacPoolService(db as any);

      await expect(service.assignEpisodeApacNumber(adminUser, 'ep-1', {})).rejects.toThrow(
        /Não há números de APAC disponíveis/i,
      );
    });

    it('should assign specific requested APAC number and update episode', async () => {
      const db = createMockDb([
        [{ id: 'ep-1', status: 'AUTORIZADA', apacNumber: null }],
        [],
        [{ id: 'pool-1', status: 'DISPONIVEL', episodeId: null }],
      ]);
      const service = new OciApacPoolService(db as any);

      const res = await service.assignEpisodeApacNumber(adminUser, 'ep-1', {
        apacNumber: '252670087701-9',
      });

      expect(res).toEqual({ episodeId: 'ep-1' });
      expect(db.update).toHaveBeenCalledTimes(2);
    });
  });

  describe('importApacRangeTxt', () => {
    it('should reject unauthorized profile', async () => {
      const db = createMockDb();
      const service = new OciApacPoolService(db as any);

      await expect(service.importApacRangeTxt(recepUser, null as any)).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('should reject missing file or buffer', async () => {
      const db = createMockDb();
      const service = new OciApacPoolService(db as any);

      await expect(service.importApacRangeTxt(adminUser, null as any)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should reject file with no valid APAC numbers', async () => {
      const db = createMockDb();
      const service = new OciApacPoolService(db as any);

      await expect(
        service.importApacRangeTxt(adminUser, {
          originalname: 'empty.txt',
          buffer: Buffer.from('UNIDADE: TESTE\nsem numeros validos'),
        } as any),
      ).rejects.toThrow(/Nenhum número de APAC válido/i);
    });

    it('should import new numbers and skip already existing ones', async () => {
      const content = [
        'UNIDADE: PREFEITURA DE SÃO BENTO',
        'Nº OFICIO: 01/2026',
        'SEQUENCIA DISTRIBUÍDA: APAC OCI 2026',
        'faixa de 252670087701 ate 252670087703',
        '252670087701-9',
        '252670087702-0',
        '252670087703-0',
      ].join('\n');

      const db = createMockDb([[{ apacNumber: '252670087701-9' }]]);
      const service = new OciApacPoolService(db as any);

      const res = await service.importApacRangeTxt(adminUser, {
        originalname: 'faixa.txt',
        buffer: Buffer.from(content, 'utf-8'),
      } as any);

      expect(res.totalFound).toBe(3);
      expect(res.insertedCount).toBe(2);
      expect(res.skippedCount).toBe(1);
      expect(res.unitName).toBe('PREFEITURA DE SÃO BENTO');
      expect(db.insert).toHaveBeenCalledTimes(2); // batch + numbers
    });
  });

  describe('listApacNumbers', () => {
    it('should reject unauthorized profile', async () => {
      const db = createMockDb();
      const service = new OciApacPoolService(db as any);

      await expect(service.listApacNumbers(recepUser)).rejects.toThrow(ForbiddenException);
    });

    it('should return summary, batches, and enriched items with filters', async () => {
      const batches = [{ id: 'b1', unitName: 'SÃO BENTO', createdAt: '2026-12-01' }];
      const allNumbers = [
        { id: 'n1', apacNumber: '252670087701-9', numericSequence: '252670087701', status: 'DISPONIVEL', episodeId: null },
        { id: 'n2', apacNumber: '252670087702-0', numericSequence: '252670087702', status: 'EM_USO', episodeId: 'ep-1' },
        { id: 'n3', apacNumber: '252670087703-0', numericSequence: '252670087703', status: 'CANCELADA', episodeId: null },
      ];
      const eps = [{ id: 'ep-1', protocolNumber: 'OCI-2026-0001', status: 'EM_EXECUCAO', patientId: 'p-1' }];
      const pats = [{ id: 'p-1', name: 'Maria Silva' }];

      const db = createMockDb([batches, allNumbers, eps, pats]);
      const service = new OciApacPoolService(db as any);

      const res = await service.listApacNumbers(adminUser, {
        status: 'EM_USO',
        search: '87702',
        limit: 10,
      });

      expect(res.summary).toEqual({
        total: 3,
        available: 1,
        inUse: 1,
        cancelled: 1,
        batchesCount: 1,
      });
      expect(res.items).toHaveLength(1);
      expect(res.items[0].episode).toEqual({
        id: 'ep-1',
        protocolNumber: 'OCI-2026-0001',
        status: 'EM_EXECUCAO',
        patientName: 'Maria Silva',
      });
    });
  });
});
