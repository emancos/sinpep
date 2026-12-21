import { NotFoundException } from '@nestjs/common';
import axios from 'axios';
import { HealthCentersService } from './health-centers.service';

jest.mock('axios');

describe('HealthCentersService', () => {
  const mockedAxios = axios as jest.Mocked<typeof axios>;
  const originalEnv = process.env;

  const createMockDb = () => {
    const returning = jest.fn();
    const values = jest.fn(() => ({ returning }));
    const whereUpdate = jest.fn(() => ({ returning }));
    const set = jest.fn(() => ({ where: whereUpdate }));
    const whereDelete = jest.fn(() => ({ returning }));

    return {
      insert: jest.fn(() => ({ values })),
      update: jest.fn(() => ({ set })),
      delete: jest.fn(() => ({ where: whereDelete })),
      query: {
        healthCenters: {
          findMany: jest.fn(),
          findFirst: jest.fn(),
        },
      },
      _mocks: { returning, whereDelete },
    } as any;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    process.env = {
      ...originalEnv,
      SAUDE_API_CLIENT_ID: 'cid',
      SAUDE_API_CLIENT_SECRET: 'csec',
      INTEGRA_SUS_URL: 'http://integra.local',
    };
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('creates health center enriching from CNES when 7-digit CNES is provided', async () => {
    const db = createMockDb();
    mockedAxios.post.mockResolvedValueOnce({ data: { access_token: 'tok' } });
    mockedAxios.get.mockResolvedValueOnce({
      data: {
        data: [
          {
            noFantasia: 'UBS Central',
            noLogradouro: 'Rua A',
            nuEndereco: '10',
            noBairro: 'Centro',
            noMunicipio: 'Cidade',
            sgUf: 'PB',
            coCep: '58000000',
          },
        ],
      },
    });
    db._mocks.returning.mockResolvedValueOnce([{ id: 'hc-1', name: 'UBS Central', cnes: '1234567' }]);

    const service = new HealthCentersService(db);
    const res = await service.create({ cnes: '1234567' } as any);
    expect(res.name).toBe('UBS Central');
  });

  it('findAll filters, sorts, and paginates', async () => {
    const db = createMockDb();
    db.query.healthCenters.findMany
      .mockResolvedValueOnce([{ id: '1' }, { id: '2' }])
      .mockResolvedValueOnce([{ id: '1', name: 'UBS A' }]);

    const service = new HealthCentersService(db);
    const res = await service.findAll({ page: 1, limit: 1, sortBy: 'cnes', sortOrder: 'desc', search: 'UBS' } as any);
    expect(res).toEqual({ data: [{ id: '1', name: 'UBS A' }], total: 2 });
  });

  it('findOne throws NotFoundException when missing', async () => {
    const db = createMockDb();
    db.query.healthCenters.findFirst.mockResolvedValue(null);
    const service = new HealthCentersService(db);
    await expect(service.findOne('missing')).rejects.toThrow(NotFoundException);
  });

  it('updates health center enriching empty fields from CNES and toggles active', async () => {
    const db = createMockDb();
    db.query.healthCenters.findFirst
      .mockResolvedValueOnce({ id: 'hc-1', cnes: '1234567', name: null, address: null, stSolicitante: null, stExecutante: null, stCotaTabela: null, stSolicitaFora: null })
      .mockResolvedValueOnce({ id: 'hc-1', isActive: true });
    mockedAxios.post.mockResolvedValueOnce({ data: { access_token: 'tok' } });
    mockedAxios.get.mockResolvedValueOnce({
      data: {
        data: [
          {
            noFantasia: 'UBS Enriched',
            noLogradouro: 'Av B',
            stSolicitante: true,
            stExecutante: false,
            stCotaTabela: true,
            stSolicitaFora: false,
            sgUf: 'PB',
          },
        ],
      },
    });
    db._mocks.returning
      .mockResolvedValueOnce([{ id: 'hc-1', name: 'UBS Enriched' }])
      .mockResolvedValueOnce([{ id: 'hc-1', isActive: false }]);

    const service = new HealthCentersService(db);
    const updated = await service.update('hc-1', { active: true } as any);
    expect(updated.name).toBe('UBS Enriched');

    const toggled = await service.toggleActive('hc-1');
    expect(toggled.isActive).toBe(false);
  });

  it('removes health center or falls back to deactivation on FK violation 23503', async () => {
    const db = createMockDb();
    db.query.healthCenters.findFirst.mockResolvedValue({ id: 'hc-1', isActive: true });
    db._mocks.returning.mockResolvedValueOnce([{ id: 'hc-1' }]);

    const service = new HealthCentersService(db);
    expect(await service.remove('hc-1')).toEqual({ id: 'hc-1' });

    // FK error 23503
    db._mocks.whereDelete.mockImplementationOnce(() => ({
      returning: jest.fn().mockRejectedValue({ code: '23503' }),
    }));
    db._mocks.returning.mockResolvedValueOnce([{ id: 'hc-1', isActive: false }]);
    const deact = await service.remove('hc-1');
    expect(deact.isActive).toBe(false);
    expect(deact.message).toContain('desativada');
  });

  it('searchCnes and searchProfessionals handle missing env and API errors', async () => {
    const db = createMockDb();
    const service = new HealthCentersService(db);
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    mockedAxios.post.mockResolvedValueOnce({ data: { access_token: 'tok' } });
    mockedAxios.get.mockResolvedValueOnce({ data: { data: [{ nome: 'Dr' }] } });
    expect(await service.searchProfessionals({ cnes: '123' })).toEqual({ data: [{ nome: 'Dr' }] });

    mockedAxios.post.mockRejectedValueOnce(new Error('net'));
    await expect(service.searchProfessionals({ cnes: '123' })).rejects.toThrow(NotFoundException);

    delete process.env.INTEGRA_SUS_URL;
    await expect(service.searchCnes({ cnes: '123' })).rejects.toThrow(NotFoundException);
    await expect(service.searchProfessionals({ cnes: '123' })).rejects.toThrow(NotFoundException);

    errSpy.mockRestore();
  });
});
