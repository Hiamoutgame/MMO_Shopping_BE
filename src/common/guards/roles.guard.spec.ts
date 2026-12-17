import { Test, TestingModule } from '@nestjs/testing';
import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { RolesGuard } from './roles.guard';
import { Account } from '../../modules/identity/entities/account.entity';
import { Role } from '../../modules/identity/entities/role.entity';
import { AccountStatus } from '../../modules/identity/enums/account-status.enum';

describe('RolesGuard - Access Control (BIZ-05, BIZ-20)', () => {
  let guard: RolesGuard;
  let reflector: Reflector;
  let jwtService: JwtService;
  let accountRepo: Repository<Account>;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolesGuard,
        {
          provide: Reflector,
          useValue: {
            getAllAndOverride: jest.fn(),
          },
        },
        {
          provide: JwtService,
          useValue: {
            verifyAsync: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Account),
          useValue: {
            findOne: jest.fn(),
          },
        },
      ],
    }).compile();

    guard = module.get<RolesGuard>(RolesGuard);
    reflector = module.get<Reflector>(Reflector);
    jwtService = module.get<JwtService>(JwtService);
    accountRepo = module.get(getRepositoryToken(Account));
  });

  type MockRequest = {
    headers: { authorization?: string };
    user?: { roleCode?: string };
  };

  const createMockExecutionContext = (token?: string): ExecutionContext => {
    const request: MockRequest = {
      headers: {
        authorization: token ? `Bearer ${token}` : undefined,
      },
      user: undefined,
    };

    return {
      switchToHttp: () => ({
        getRequest: <T = MockRequest>() => request as unknown as T,
      }),
      getHandler: jest.fn(),
      getClass: jest.fn(),
    } as unknown as ExecutionContext;
  };

  describe('No role requirement (public endpoints)', () => {
    it('should allow access when no roles are required', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);

      const context = createMockExecutionContext();
      const result = await guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should allow access when empty roles array', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue([]);

      const context = createMockExecutionContext();
      const result = await guard.canActivate(context);

      expect(result).toBe(true);
    });
  });

  describe('Authentication required', () => {
    it('should throw UnauthorizedException when no token provided', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['USER']);

      const context = createMockExecutionContext();

      await expect(guard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(guard.canActivate(context)).rejects.toThrow(
        'No token provided',
      );
    });

    it('should throw UnauthorizedException when token is invalid', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['USER']);
      jest
        .spyOn(jwtService, 'verifyAsync')
        .mockRejectedValue(new Error('Invalid token'));

      const context = createMockExecutionContext('invalid-token');

      await expect(guard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(guard.canActivate(context)).rejects.toThrow('Invalid token');
    });

    it('should throw UnauthorizedException when account not found in database', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['USER']);
      jest.spyOn(jwtService, 'verifyAsync').mockResolvedValue({
        subject: 'account-id-123',
        email: 'test@example.com',
      });
      jest.spyOn(accountRepo, 'findOne').mockResolvedValue(null);

      const context = createMockExecutionContext('valid-token');

      await expect(guard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(guard.canActivate(context)).rejects.toThrow(
        'Account not found',
      );
    });

    it('should throw UnauthorizedException when account is suspended', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['ADMIN']);
      jest.spyOn(jwtService, 'verifyAsync').mockResolvedValue({
        subject: 'admin-suspended',
        email: 'suspended@example.com',
      });
      jest.spyOn(accountRepo, 'findOne').mockResolvedValue({
        id: 'admin-suspended',
        email: 'suspended@example.com',
        status: AccountStatus.SUSPENDED,
        role: { id: 'role-admin', code: 'ADMIN' } as Role,
      } as Account);

      const context = createMockExecutionContext('valid-token');

      await expect(guard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
    });
  });

  describe('BIZ-05: USER cannot access ADMIN-only endpoints', () => {
    it('should throw ForbiddenException when USER tries to access ADMIN endpoint', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['ADMIN']);
      jest.spyOn(jwtService, 'verifyAsync').mockResolvedValue({
        subject: 'user-account-id',
        email: 'user@example.com',
      });

      const mockUserAccount: Partial<Account> = {
        id: 'user-account-id',
        email: 'user@example.com',
        role: { id: 'role-user', code: 'USER' } as Role,
      };

      jest
        .spyOn(accountRepo, 'findOne')
        .mockResolvedValue(mockUserAccount as Account);

      const context = createMockExecutionContext('user-token');

      await expect(guard.canActivate(context)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(guard.canActivate(context)).rejects.toThrow(
        'Role USER does not have access to this resource',
      );
    });

    it('should allow USER to access USER-only endpoints', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['USER']);
      jest.spyOn(jwtService, 'verifyAsync').mockResolvedValue({
        subject: 'user-account-id',
        email: 'user@example.com',
      });

      const mockUserAccount: Partial<Account> = {
        id: 'user-account-id',
        email: 'user@example.com',
        role: { id: 'role-user', code: 'USER' } as Role,
      };

      jest
        .spyOn(accountRepo, 'findOne')
        .mockResolvedValue(mockUserAccount as Account);

      const context = createMockExecutionContext('user-token');
      const result = await guard.canActivate(context);

      expect(result).toBe(true);

      const request = context.switchToHttp().getRequest<MockRequest>();
      expect(request.user).toBeDefined();
      expect(request.user?.roleCode).toBe('USER');
    });
  });

  describe('BIZ-20: ADMIN can access all endpoints', () => {
    it('should allow ADMIN to access ADMIN-only endpoints', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['ADMIN']);
      jest.spyOn(jwtService, 'verifyAsync').mockResolvedValue({
        subject: 'admin-account-id',
        email: 'admin@example.com',
      });

      const mockAdminAccount: Partial<Account> = {
        id: 'admin-account-id',
        email: 'admin@example.com',
        role: { id: 'role-admin', code: 'ADMIN' } as Role,
      };

      jest
        .spyOn(accountRepo, 'findOne')
        .mockResolvedValue(mockAdminAccount as Account);

      const context = createMockExecutionContext('admin-token');
      const result = await guard.canActivate(context);

      expect(result).toBe(true);

      const request = context.switchToHttp().getRequest<MockRequest>();
      expect(request.user).toBeDefined();
      expect(request.user?.roleCode).toBe('ADMIN');
    });

    it('should NOT allow ADMIN to access USER-role-restricted endpoints', async () => {
      // BIZ-20: ADMIN endpoints require @Roles('ADMIN')
      // USER endpoints require @Roles('USER') + ownership check
      // This prevents ADMIN from using USER APIs without proper context
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['USER']);
      jest.spyOn(jwtService, 'verifyAsync').mockResolvedValue({
        subject: 'admin-account-id',
        email: 'admin@example.com',
      });

      const mockAdminAccount: Partial<Account> = {
        id: 'admin-account-id',
        email: 'admin@example.com',
        role: { id: 'role-admin', code: 'ADMIN' } as Role,
      };

      jest
        .spyOn(accountRepo, 'findOne')
        .mockResolvedValue(mockAdminAccount as Account);

      const context = createMockExecutionContext('admin-token');

      // ADMIN should not pass USER role guard
      // If ADMIN needs to act as user, use impersonation or separate endpoints
      await expect(guard.canActivate(context)).rejects.toThrow(
        ForbiddenException,
      );
    });
  });

  describe('Edge cases', () => {
    it('should handle token with legacy sub field', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['USER']);
      jest.spyOn(jwtService, 'verifyAsync').mockResolvedValue({
        sub: 'account-id-legacy',
        email: 'legacy@example.com',
      });

      const mockAccount: Partial<Account> = {
        id: 'account-id-legacy',
        email: 'legacy@example.com',
        role: { id: 'role-user', code: 'USER' } as Role,
      };

      jest
        .spyOn(accountRepo, 'findOne')
        .mockResolvedValue(mockAccount as Account);

      const context = createMockExecutionContext('legacy-token');
      const result = await guard.canActivate(context);

      expect(result).toBe(true);
    });

    it('should throw when token has no subject or sub', async () => {
      jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['USER']);
      jest.spyOn(jwtService, 'verifyAsync').mockResolvedValue({
        email: 'nosubject@example.com',
      });

      const context = createMockExecutionContext('no-subject-token');

      await expect(guard.canActivate(context)).rejects.toThrow(
        UnauthorizedException,
      );
      await expect(guard.canActivate(context)).rejects.toThrow(
        'Account identifier missing from token',
      );
    });
  });
});
