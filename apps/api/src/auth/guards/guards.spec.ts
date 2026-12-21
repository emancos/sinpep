import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';
import { NonDoctorGuard } from './non-doctor.guard';

const createContext = (user?: any): ExecutionContext =>
  ({
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => ({ user }),
    }),
  }) as unknown as ExecutionContext;

describe('Auth Guards', () => {
  describe('PermissionsGuard', () => {
    it('allows when no required permissions metadata exists', () => {
      const reflector = { getAllAndOverride: jest.fn().mockReturnValue(undefined) } as unknown as Reflector;
      const guard = new PermissionsGuard(reflector);
      expect(guard.canActivate(createContext())).toBe(true);
    });

    it('denies when user or user.permissions is missing', () => {
      const reflector = { getAllAndOverride: jest.fn().mockReturnValue(['patients:read']) } as unknown as Reflector;
      const guard = new PermissionsGuard(reflector);
      expect(guard.canActivate(createContext(undefined))).toBe(false);
      expect(guard.canActivate(createContext({}))).toBe(false);
    });

    it('allows admin:access regardless of required permissions', () => {
      const reflector = { getAllAndOverride: jest.fn().mockReturnValue(['x:y']) } as unknown as Reflector;
      const guard = new PermissionsGuard(reflector);
      expect(guard.canActivate(createContext({ permissions: ['admin:access'] }))).toBe(true);
    });

    it('checks every required permission for non-admin users', () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue(['patients:read', 'patients:write']),
      } as unknown as Reflector;
      const guard = new PermissionsGuard(reflector);
      expect(guard.canActivate(createContext({ permissions: ['patients:read'] }))).toBe(false);
      expect(guard.canActivate(createContext({ permissions: ['patients:read', 'patients:write'] }))).toBe(true);
    });
  });

  describe('NonDoctorGuard', () => {
    const makeDb = (doctorRecord: any = null) =>
      ({
        query: {
          doctors: {
            findFirst: jest.fn().mockResolvedValue(doctorRecord),
          },
        },
      }) as any;

    it('throws ForbiddenException when user is missing', async () => {
      const guard = new NonDoctorGuard(makeDb());
      await expect(guard.canActivate(createContext(undefined))).rejects.toThrow(ForbiddenException);
    });

    it('allows admin users without querying doctors table', async () => {
      const db = makeDb({ id: 'd1' });
      const guard = new NonDoctorGuard(db);
      await expect(guard.canActivate(createContext({ id: 'u1', permissions: ['admin:access'] }))).resolves.toBe(true);
      expect(db.query.doctors.findFirst).not.toHaveBeenCalled();
    });

    it('throws ForbiddenException if user is linked to a doctor', async () => {
      const guard = new NonDoctorGuard(makeDb({ id: 'd1', userId: 'u1' }));
      await expect(guard.canActivate(createContext({ id: 'u1', permissions: ['rooms:manage'] }))).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('allows non-doctor authenticated users', async () => {
      const guard = new NonDoctorGuard(makeDb(null));
      await expect(guard.canActivate(createContext({ id: 'u1', permissions: ['rooms:manage'] }))).resolves.toBe(true);
    });
  });
});
