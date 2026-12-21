import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { BrandingsService } from './brandings.service';

describe('BrandingsService', () => {
  const createMockDb = () => {
    const whereUpdate = jest.fn().mockResolvedValue(undefined);
    const set = jest.fn(() => ({ where: whereUpdate, then: (resolve: any) => resolve(undefined) }));
    const values = jest.fn().mockResolvedValue(undefined);
    const whereDelete = jest.fn().mockResolvedValue(undefined);
    return {
      query: {
        municipalityBrandings: {
          findFirst: jest.fn(),
          findMany: jest.fn(),
        },
      },
      insert: jest.fn(() => ({ values })),
      update: jest.fn(() => ({ set })),
      delete: jest.fn(() => ({ where: whereDelete })),
    } as any;
  };

  it('getPublicBranding resolves by slug, default, any active, or static fallback', async () => {
    const db = createMockDb();
    const service = new BrandingsService(db);

    db.query.municipalityBrandings.findFirst.mockResolvedValueOnce({ id: '1', slug: 'joao-pessoa' });
    expect((await service.getPublicBranding(' Joao-Pessoa ')).slug).toBe('joao-pessoa');

    db.query.municipalityBrandings.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: '2', slug: 'default-city', isDefault: true });
    expect((await service.getPublicBranding('missing')).slug).toBe('default-city');

    db.query.municipalityBrandings.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: '3', slug: 'any-active' });
    expect((await service.getPublicBranding()).slug).toBe('any-active');

    db.query.municipalityBrandings.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    expect((await service.getPublicBranding()).slug).toBe('padrao');
  });

  it('lists public brandings and admin brandings with/without search', async () => {
    const db = createMockDb();
    db.query.municipalityBrandings.findMany.mockResolvedValue([{ id: '1', slug: 'a' }]);
    const service = new BrandingsService(db);

    expect(await service.getPublicList()).toEqual([{ id: '1', slug: 'a' }]);
    expect(await service.findAll('cid')).toEqual([{ id: '1', slug: 'a' }]);
    expect(await service.findAll()).toEqual([{ id: '1', slug: 'a' }]);
  });

  it('findOne throws NotFoundException when missing', async () => {
    const db = createMockDb();
    db.query.municipalityBrandings.findFirst.mockResolvedValue(null);
    const service = new BrandingsService(db);
    await expect(service.findOne('x')).rejects.toThrow(NotFoundException);
  });

  it('creates branding, rejects duplicate slug, and resets default when isDefault=true', async () => {
    const db = createMockDb();
    const service = new BrandingsService(db);

    db.query.municipalityBrandings.findFirst.mockResolvedValueOnce({ id: 'existing' });
    await expect(
      service.create({
        slug: 'my city',
        name: 'My City',
        fullName: 'Pref',
        department: 'SMS',
        systemSubtitle: 'Sub',
        coatOfArmsUrl: '/b.png',
      } as any),
    ).rejects.toThrow(ConflictException);

    db.query.municipalityBrandings.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'new-1', slug: 'my-city' });
    const created = await service.create({
      slug: 'My City',
      name: 'My City',
      fullName: 'Pref',
      department: 'SMS',
      systemSubtitle: 'Sub',
      coatOfArmsUrl: '/b.png',
      isDefault: true,
    } as any);
    expect(created.slug).toBe('my-city');
    expect(db.update).toHaveBeenCalled();
    expect(db.insert).toHaveBeenCalled();
  });

  it('updates branding, checks slug collision, updates coat of arms, and deletes non-default', async () => {
    const db = createMockDb();
    const service = new BrandingsService(db);
    const current = {
      id: 'b1',
      slug: 'old',
      name: 'Old',
      fullName: 'Old Full',
      department: 'SMS',
      networkName: 'Rede',
      systemTitle: 'SINPeP',
      systemSubtitle: 'Sub',
      description: 'Desc',
      badgeText: 'Badge',
      coatOfArmsUrl: '/old.png',
      logoUrl: null,
      primaryGradientStart: '#000',
      primaryGradientEnd: '#111',
      footerText: 'Foot',
      supportContact: null,
      isDefault: false,
      isActive: true,
    };

    // Collision
    db.query.municipalityBrandings.findFirst
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce({ id: 'b2', slug: 'taken' });
    await expect(service.update('b1', { slug: 'taken' } as any)).rejects.toThrow(ConflictException);

    // Valid update
    db.query.municipalityBrandings.findFirst
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ ...current, slug: 'new-slug', isDefault: true });
    const updated = await service.update('b1', { slug: 'new slug', name: 'New', isDefault: true } as any);
    expect(updated.slug).toBe('new-slug');

    // Coat of arms
    db.query.municipalityBrandings.findFirst
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce({ ...current, coatOfArmsUrl: '/new.png' });
    expect((await service.updateCoatOfArms('b1', '/new.png')).coatOfArmsUrl).toBe('/new.png');

    // Delete default blocked
    db.query.municipalityBrandings.findFirst.mockResolvedValueOnce({ ...current, isDefault: true });
    await expect(service.delete('b1')).rejects.toThrow(BadRequestException);

    // Delete non-default succeeds
    db.query.municipalityBrandings.findFirst.mockResolvedValueOnce(current);
    expect((await service.delete('b1')).success).toBe(true);
  });
});
