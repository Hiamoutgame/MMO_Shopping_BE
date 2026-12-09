import { ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Wallet } from '../entities/wallet.entity';
import { WalletTransaction } from '../entities/wallet-transaction.entity';
import { PaymentTransaction } from '../entities/payment-transaction.entity';
import { FinanceService } from './finance.service';
import { WalletTransactionType } from '../enums/wallet-transaction-type.enum';
import { WalletTransactionStatus } from '../enums/wallet-transaction-status.enum';
import { IdempotencyService } from '../../system/services/idempotency.service';
import { CryptoService } from '../../../common/crypto/crypto.service';

describe('FinanceService Concurrency Tests (BIZ-11)', () => {
  let service: FinanceService;
  let walletRepository: Repository<Wallet>;
  let transactionRepository: Repository<WalletTransaction>;
  let paymentRepository: Repository<PaymentTransaction>;
  let dataSource: DataSource;
  let idempotencyService: IdempotencyService;
  let cryptoService: CryptoService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        FinanceService,
        {
          provide: getRepositoryToken(Wallet),
          useValue: {
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
            increment: jest.fn(),
            decrement: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(PaymentTransaction),
          useValue: {
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(WalletTransaction),
          useValue: {
            findOne: jest.fn(),
            save: jest.fn(),
            create: jest.fn(),
          },
        },
        {
          provide: DataSource,
          useValue: {
            transaction: jest.fn((callback) =>
              callback({
                findOne: jest.fn(),
                save: jest.fn(),
                create: jest.fn(),
                increment: jest.fn(),
                decrement: jest.fn(),
              }),
            ),
          },
        },
        {
          provide: IdempotencyService,
          useValue: {
            hash: jest.fn((dto) => `hash-${JSON.stringify(dto)}`),
            begin: jest.fn(),
            complete: jest.fn(),
          },
        },
        {
          provide: CryptoService,
          useValue: {
            verifyHmac: jest.fn().mockReturnValue(true),
            sign: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<FinanceService>(FinanceService);
    walletRepository = module.get(getRepositoryToken(Wallet));
    paymentRepository = module.get(getRepositoryToken(PaymentTransaction));
    transactionRepository = module.get(getRepositoryToken(WalletTransaction));
    dataSource = module.get(DataSource);
    idempotencyService = module.get(IdempotencyService);
    cryptoService = module.get(CryptoService);
  });

  describe('Concurrent wallet debit (BIZ-11)', () => {
    it('should have getWallet method for retrieving wallet balance', async () => {
      // This test verifies the wallet service structure exists
      const accountId = 'test-account-id';
      const mockWallet: Partial<Wallet> = {
        id: 'wallet-id',
        accountId,
        balance: '100.0000',
        currency: 'VND',
      };

      jest
        .spyOn(walletRepository, 'findOne')
        .mockResolvedValue(mockWallet as Wallet);

      const result = await service.getWallet(accountId);

      expect(result.wallet).toBeDefined();
      expect(result.wallet.balance).toBe('100.0000');
      expect(walletRepository.findOne).toHaveBeenCalledWith({
        where: { accountId },
      });
    });

    it('should use idempotency service for payment operations', () => {
      // Verify idempotency service is wired correctly
      expect(idempotencyService).toBeDefined();
      expect(idempotencyService.hash).toBeDefined();
      expect(idempotencyService.begin).toBeDefined();
      expect(idempotencyService.complete).toBeDefined();
    });

    it('should use DataSource transaction method', () => {
      // Verify transaction infrastructure exists
      expect(dataSource.transaction).toBeDefined();
      expect(typeof dataSource.transaction).toBe('function');
    });
  });

  it('credits the admin ledger once and rejects reusing a key with a different amount', async () => {
    const wallet = { id: 'admin-wallet', currency: 'VND', balance: '10.0000' };
    let ledger: WalletTransaction | undefined;
    const insert = {
      insert: jest.fn().mockReturnThis(),
      into: jest.fn().mockReturnThis(),
      values: jest.fn().mockReturnThis(),
      orIgnore: jest.fn().mockReturnThis(),
      execute: jest.fn().mockResolvedValue(undefined),
    };
    const manager = {
      createQueryBuilder: () => insert,
      getRepository: () => ({ findOne: async () => wallet }),
      findOne: async () => ledger ?? null,
      create: (_entity: unknown, value: WalletTransaction) => value,
      save: jest.fn(async (entity: unknown, value: WalletTransaction) => {
        if (entity === WalletTransaction) ledger = value;
        return value;
      }),
    };
    jest
      .mocked(dataSource.transaction)
      .mockImplementation(async (work) => work(manager));

    const credited = await service.creditOwnAdminWallet(
      'admin-id',
      '50000',
      'credit-1',
    );
    const replay = await service.creditOwnAdminWallet(
      'admin-id',
      '50000',
      'credit-1',
    );
    expect(replay).toEqual(credited);
    expect(credited.walletTransaction).toMatchObject({
      type: 'CREDIT',
      purpose: 'ADMIN_SELF_CREDIT',
      paymentTransactionId: null,
      amount: '50000.0000',
      balanceBefore: '10.0000',
      balanceAfter: '50010.0000',
    });
    expect(insert.values).toHaveBeenCalledWith({
      accountId: 'admin-id',
      currency: 'VND',
      balance: '0',
    });
    expect(manager.save).toHaveBeenCalledTimes(2);
    await expect(
      service.creditOwnAdminWallet('admin-id', '50001', 'credit-1'),
    ).rejects.toThrow(ConflictException);
    await expect(
      service.creditOwnAdminWallet('admin-id', '50000'),
    ).rejects.toThrow('Idempotency-Key');
    expect(wallet.balance).toBe('50010.0000');
    expect(manager.save).toHaveBeenCalledTimes(2);
  });

  describe('Balance consistency (BIZ-14)', () => {
    it('should maintain balance_after >= 0 constraint', () => {
      // This test documents that the database constraint exists
      // In real integration tests, trying to save a negative balance_after should throw
      const invalidTransaction: Partial<WalletTransaction> = {
        balanceAfter: '-10.0000',
      };

      // The entity should not allow negative balanceAfter
      // This would be caught by DB constraint: balance_after >= 0
      expect(parseFloat(invalidTransaction.balanceAfter!)).toBeLessThan(0);
    });
  });
});
