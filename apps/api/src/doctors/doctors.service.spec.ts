import { Test, TestingModule } from '@nestjs/testing';
import { DoctorsService } from './doctors.service';
import { DATABASE_CONNECTION } from '../database/database.module';
import * as bcrypt from 'bcrypt';

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('hashed-secret'),
}));

function createChain(resolvedValue: any = []) {
  const chain: any = {
    from: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    values: jest.fn().mockReturnThis(),
    returning: jest.fn().mockResolvedValue(resolvedValue),
    then: (resolve: any, reject?: any) => Promise.resolve(resolvedValue).then(resolve, reject),
  };
  return chain;
}

describe('DoctorsService', () => {
  let service: DoctorsService;
  let dbMock: any;

  beforeEach(async () => {
    dbMock = {
      select: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      transaction: jest.fn(),
      query: {
        doctors: {
          findFirst: jest.fn(),
          findMany: jest.fn(),
        },
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DoctorsService,
        { provide: DATABASE_CONNECTION, useValue: dbMock },
      ],
    }).compile();

    service = module.get<DoctorsService>(DoctorsService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('create', () => {
    it('deve criar médico com perfil restrito, usuário com forcePasswordChange=true e especialidades', async () => {
      const txMock: any = {
        select: jest
          .fn()
          // 1. profile Médico
          .mockReturnValueOnce(createChain([{ id: 'prof-med', name: 'Médico' }]))
          // 2. targetPermissions
          .mockReturnValueOnce(createChain([{ id: 'perm-1', name: 'medical-records:read' }]))
          // 3. existingProfilePerms
          .mockReturnValueOnce(createChain([{ permissionId: 'perm-1' }]))
          // 4. existingUser
          .mockReturnValueOnce(createChain([])),
        insert: jest
          .fn()
          // 1. newUser
          .mockReturnValueOnce(createChain([{ id: 'user-1', email: '11122233344@integrasistemas.tech.br' }]))
          // 2. doctor
          .mockReturnValueOnce(createChain([{ id: 'doc-1', crm: '12345', crmState: 'PB', userId: 'user-1' }]))
          // 3. doctorSpecialties
          .mockReturnValueOnce(createChain([])),
        update: jest.fn().mockReturnValue(createChain([])),
        delete: jest.fn().mockReturnValue(createChain([])),
      };

      dbMock.transaction.mockImplementation(async (cb: any) => cb(txMock));
      jest.spyOn(service, 'findOne').mockResolvedValue({
        id: 'doc-1',
        crm: '12345',
        crmState: 'PB',
        cpf: '111.222.333-44',
      } as any);

      const result = await service.create({
        name: 'Dr. Teste Fictício',
        cpf: '111.222.333-44',
        crm: '12345',
        crmState: 'PB',
        cns: '700000000000001',
        specialties: ['spec-1'],
      } as any);

      expect(bcrypt.hash).toHaveBeenCalledWith('11122233344', 10);
      expect(txMock.insert).toHaveBeenCalledTimes(3);
      expect(result.id).toBe('doc-1');
    });
  });

  describe('updateDoctorCpfAndCredentialsByCns', () => {
    it('deve retornar null quando CPF informado estiver mascarado ou inválido', async () => {
      const res1 = await service.updateDoctorCpfAndCredentialsByCns('700000000000001', 'XXX.222.333-XX');
      const res2 = await service.updateDoctorCpfAndCredentialsByCns('700000000000001', '12345');

      expect(res1).toBeNull();
      expect(res2).toBeNull();
      expect(dbMock.select).not.toHaveBeenCalled();
    });

    it('deve ignorar atualização se o médico já possuir CPF completo (11 dígitos sem máscara)', async () => {
      dbMock.select.mockReturnValueOnce(
        createChain([
          {
            id: 'doc-1',
            cns: '700000000000001',
            cpf: '111.222.333-44',
            userId: 'user-1',
          },
        ]),
      );

      const res = await service.updateDoctorCpfAndCredentialsByCns('700000000000001', '11122233344');

      expect(res).toBeNull();
      expect(dbMock.update).not.toHaveBeenCalled();
    });

    it('deve atualizar CPF mascarado do médico e regenerar email/senha do usuário vinculado', async () => {
      dbMock.select.mockReturnValueOnce(
        createChain([
          {
            id: 'doc-2',
            cns: '700000000000002',
            cpf: 'XXX.222.333-XX',
            userId: 'user-2',
          },
        ]),
      );

      const updateDoctorChain = createChain([
        { id: 'doc-2', cns: '700000000000002', cpf: '111.222.333-44' },
      ]);
      const updateUserChain = createChain([]);

      dbMock.update
        .mockReturnValueOnce(updateDoctorChain)
        .mockReturnValueOnce(updateUserChain);

      const res = await service.updateDoctorCpfAndCredentialsByCns('700000000000002', '11122233344');

      expect(res).toEqual(
        expect.objectContaining({
          id: 'doc-2',
          cpf: '111.222.333-44',
        }),
      );
      expect(updateUserChain.set).toHaveBeenCalledWith(
        expect.objectContaining({
          email: '11122233344@integrasistemas.tech.br',
          passwordHash: 'hashed-secret',
        }),
      );
    });
  });
});
