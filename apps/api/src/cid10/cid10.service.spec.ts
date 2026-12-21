import { Cid10Service } from './cid10.service';

describe('Cid10Service', () => {
  const createMockDb = () =>
    ({
      execute: jest.fn(),
      query: {
        cid10: {
          findMany: jest.fn(),
        },
      },
    }) as any;

  it('returns active cid10 entries when query is empty', async () => {
    const db = createMockDb();
    db.query.cid10.findMany.mockResolvedValue([{ code: 'A00', description: 'Cólera' }]);

    const service = new Cid10Service(db);
    const res = await service.search('   ');
    expect(res).toEqual([{ code: 'A00', description: 'Cólera' }]);
    expect(db.execute).not.toHaveBeenCalled();
  });

  it('executes unaccent SQL query and formats dotless code (e.g. M511 -> M51.1)', async () => {
    const db = createMockDb();
    db.execute.mockResolvedValue({ rows: [{ code: 'M51.1', description: 'Transtornos' }] });

    const service = new Cid10Service(db);
    const res = await service.search('M511');
    expect(db.execute).toHaveBeenCalled();
    expect(res).toEqual([{ code: 'M51.1', description: 'Transtornos' }]);
  });

  it('handles array return from db.execute', async () => {
    const db = createMockDb();
    db.execute.mockResolvedValue([{ code: 'J00' }]);

    const service = new Cid10Service(db);
    expect(await service.search('J00')).toEqual([{ code: 'J00' }]);
  });

  it('falls back to drizzle findMany when unaccent SQL fails', async () => {
    const db = createMockDb();
    db.execute.mockRejectedValue(new Error('function unaccent does not exist'));
    db.query.cid10.findMany.mockImplementation(async ({ where }: any) => {
      if (typeof where === 'function') {
        where(
          { isActive: 'isActive', code: 'code', description: 'description' },
          { or: jest.fn(), ilike: jest.fn(), and: jest.fn(), eq: jest.fn() },
        );
      }
      return [{ code: 'I10', description: 'Hipertensão' }];
    });

    const service = new Cid10Service(db);
    const res = await service.search('Hipertensao');
    expect(res).toEqual([{ code: 'I10', description: 'Hipertensão' }]);
  });
});
