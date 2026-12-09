import { BadRequestException, ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DataSource, Repository } from 'typeorm';
import { CreateAccountDto } from '../dto/create-account.dto';
import { UpdateAccountDto } from '../dto/update-account.dto';
import { Account } from '../entities/account.entity';
import { Role } from '../entities/role.entity';
import { AccountStatus } from '../enums/account-status.enum';
import { AccountService } from './account.service';

describe('Supported account roles', () => {
  it.each(['SELLER', 'OWNER', ''])(
    'rejects role %s in both account DTOs',
    async (roleCode) => {
      const create = plainToInstance(CreateAccountDto, {
        email: 'customer@example.com',
        password: 'secret123',
        roleCode,
      });
      const update = plainToInstance(UpdateAccountDto, { roleCode });
      for (const dto of [create, update]) {
        expect(
          (await validate(dto)).some((error) => error.property === 'roleCode'),
        ).toBe(true);
      }
    },
  );

  it.each(['USER', 'ADMIN', 'user'])(
    'accepts supported role %s',
    async (roleCode) => {
      const dto = plainToInstance(CreateAccountDto, {
        email: 'customer@example.com',
        password: 'secret123',
        roleCode,
      });
      expect(await validate(dto)).toHaveLength(0);
    },
  );

  it('rejects unsupported role assignment before any account or role mutation', async () => {
    const accounts = { findOne: jest.fn(), save: jest.fn() };
    const roles = { findOne: jest.fn(), create: jest.fn(), save: jest.fn() };
    const db = { createQueryRunner: jest.fn() };
    const service = new AccountService(
      accounts as unknown as Repository<Account>,
      roles as unknown as Repository<Role>,
      db as unknown as DataSource,
    );

    await expect(
      service.create({
        email: 'new@example.com',
        password: 'secret123',
        roleCode: 'SELLER',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.update('existing-account', { roleCode: 'SELLER' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(accounts.findOne).not.toHaveBeenCalled();
    expect(accounts.save).not.toHaveBeenCalled();
    expect(roles.findOne).not.toHaveBeenCalled();
    expect(roles.save).not.toHaveBeenCalled();
    expect(db.createQueryRunner).not.toHaveBeenCalled();
  });
});

describe('Last active admin protection', () => {
  const createMockService = (activeAdmins: Partial<Account>[]) => {
    const accounts = { findOne: jest.fn(), save: jest.fn() };
    const roles = {
      findOne: jest
        .fn()
        .mockImplementation(
          ({ where: { code } }: { where: { code: string } }) => ({
            id: `role-${code}`,
            code,
          }),
        ),
    };

    const qb = {
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      setLock: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(activeAdmins),
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 1 }),
    };

    const manager = {
      findOne: jest.fn().mockResolvedValue(activeAdmins[0] ?? null),
      save: jest
        .fn()
        .mockImplementation((_entity: unknown, acc: Partial<Account>) => acc),
      softDelete: jest.fn().mockResolvedValue({ affected: 1 }),
      createQueryBuilder: jest.fn().mockReturnValue(qb),
    };

    const db = {
      transaction: jest
        .fn()
        .mockImplementation((cb: (m: typeof manager) => Promise<unknown>) =>
          cb(manager),
        ),
    };

    const service = new AccountService(
      accounts as unknown as Repository<Account>,
      roles as unknown as Repository<Role>,
      db as unknown as DataSource,
    );

    return { service, manager, qb };
  };

  it('rejects demoting the last active ADMIN to USER', async () => {
    const admin1 = {
      id: 'admin-1',
      email: 'admin1@example.com',
      status: AccountStatus.ACTIVE,
      role: { id: 'role-ADMIN', code: 'ADMIN' } as Role,
      deletedAt: null,
    };
    const { service, manager } = createMockService([admin1]);

    await expect(
      service.update('admin-1', { roleCode: 'USER' }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('rejects suspending the last active ADMIN', async () => {
    const admin1 = {
      id: 'admin-1',
      email: 'admin1@example.com',
      status: AccountStatus.ACTIVE,
      role: { id: 'role-ADMIN', code: 'ADMIN' } as Role,
      deletedAt: null,
    };
    const { service, manager } = createMockService([admin1]);

    await expect(
      service.update('admin-1', { status: AccountStatus.SUSPENDED }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('rejects soft-deleting the last active ADMIN', async () => {
    const admin1 = {
      id: 'admin-1',
      email: 'admin1@example.com',
      status: AccountStatus.ACTIVE,
      role: { id: 'role-ADMIN', code: 'ADMIN' } as Role,
      deletedAt: null,
    };
    const { service, manager } = createMockService([admin1]);

    await expect(service.softDelete('admin-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
    expect(manager.softDelete).not.toHaveBeenCalled();
  });

  it('allows demoting or deleting an ADMIN when another active ADMIN remains', async () => {
    const admin1 = {
      id: 'admin-1',
      email: 'admin1@example.com',
      status: AccountStatus.ACTIVE,
      role: { id: 'role-ADMIN', code: 'ADMIN' } as Role,
      deletedAt: null,
    };
    const admin2 = {
      id: 'admin-2',
      email: 'admin2@example.com',
      status: AccountStatus.ACTIVE,
      role: { id: 'role-ADMIN', code: 'ADMIN' } as Role,
      deletedAt: null,
    };
    const { service, manager } = createMockService([admin1, admin2]);

    await expect(
      service.update('admin-1', { roleCode: 'USER' }),
    ).resolves.toEqual({ id: 'admin-1' });
    expect(manager.save).toHaveBeenCalled();

    await expect(service.softDelete('admin-1')).resolves.toHaveProperty(
      'deletedAt',
    );
    expect(manager.softDelete).toHaveBeenCalledWith(Account, 'admin-1');
  });

  it('revokes active sessions when deactivating, changing role, or soft-deleting an account', async () => {
    const user1 = {
      id: 'user-1',
      email: 'user1@example.com',
      roleId: 'role-USER',
      status: AccountStatus.ACTIVE,
      role: { id: 'role-USER', code: 'USER' } as Role,
      deletedAt: null,
    };
    const { service, qb } = createMockService([user1]);

    await service.update('user-1', { status: AccountStatus.SUSPENDED });
    expect(qb.update).toHaveBeenCalledTimes(1);
    expect(qb.execute).toHaveBeenCalledTimes(1);

    await service.update('user-1', { roleCode: 'ADMIN' });
    expect(qb.update).toHaveBeenCalledTimes(2);
    expect(qb.execute).toHaveBeenCalledTimes(2);

    await service.softDelete('user-1');
    expect(qb.update).toHaveBeenCalledTimes(3);
    expect(qb.execute).toHaveBeenCalledTimes(3);
  });

  it('revokes all active sessions for target account and writes audit log', async () => {
    const auditRepo = {
      create: jest.fn((data: unknown) => data),
      save: jest.fn().mockResolvedValue(undefined),
    };
    const updateQb = {
      update: jest.fn().mockReturnThis(),
      set: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue({ affected: 3 }),
    };
    const manager = {
      findOne: jest.fn().mockResolvedValue({ id: 'user-1' }),
      createQueryBuilder: jest.fn().mockReturnValue(updateQb),
      getRepository: jest.fn().mockReturnValue(auditRepo),
    };
    const db = {
      transaction: jest
        .fn()
        .mockImplementation((cb: (m: typeof manager) => Promise<unknown>) =>
          cb(manager),
        ),
    };

    const service = new AccountService(
      {} as Repository<Account>,
      {} as Repository<Role>,
      db as unknown as DataSource,
    );

    const res = await service.revokeAllSessions(
      'admin-1',
      'user-1',
      '127.0.0.1',
    );
    expect(res).toEqual({ revokedCount: 3 });
    expect(auditRepo.save).toHaveBeenCalledTimes(1);
  });
});
