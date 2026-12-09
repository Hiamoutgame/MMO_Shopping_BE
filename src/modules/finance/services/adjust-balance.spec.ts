import {
  BadRequestException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DataSource, Repository } from 'typeorm';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { AuditService } from '../../system/services/audit.service';
import { IdempotencyService } from '../../system/services/idempotency.service';
import { AdjustBalanceDto } from '../dto/adjust-balance.dto';
import { PaymentTransaction } from '../entities/payment-transaction.entity';
import { WalletTransaction } from '../entities/wallet-transaction.entity';
import { Wallet } from '../entities/wallet.entity';
import { FinanceService } from './finance.service';

describe('AdjustBalanceDto & FinanceService.adjustBalance', () => {
  it('validates amount > 0 with <= 4 decimal places, reason 5..500 chars, and direction', async () => {
    const valid = plainToInstance(AdjustBalanceDto, {
      direction: 'CREDIT',
      amount: '50000.1234',
      reason: 'Compensation for downtime',
    });
    expect(await validate(valid)).toHaveLength(0);

    const invalidAmount = plainToInstance(AdjustBalanceDto, {
      direction: 'CREDIT',
      amount: '0',
      reason: 'Compensation',
    });
    expect(await validate(invalidAmount)).not.toHaveLength(0);

    const tooManyDecimals = plainToInstance(AdjustBalanceDto, {
      direction: 'DEBIT',
      amount: '10.12345',
      reason: 'Compensation',
    });
    expect(await validate(tooManyDecimals)).not.toHaveLength(0);

    const shortReason = plainToInstance(AdjustBalanceDto, {
      direction: 'DEBIT',
      amount: '10',
      reason: 'abc',
    });
    expect(await validate(shortReason)).not.toHaveLength(0);
  });

  const createService = (initialBalance = '100000.0000') => {
    const wallet = {
      id: 'wallet-1',
      accountId: 'user-1',
      currency: 'VND',
      balance: initialBalance,
    };
    const idempotencyService = {
      hash: jest.fn().mockReturnValue('hash-1'),
      begin: jest.fn().mockResolvedValue({
        state: 'NEW',
        record: { id: 'idem-1' },
      }),
      complete: jest.fn().mockResolvedValue(undefined),
    };
    const auditService = {
      log: jest.fn().mockResolvedValue(undefined),
    };
    const manager = {
      findOne: jest.fn(),
      getRepository: jest.fn().mockReturnValue({
        findOne: jest.fn().mockResolvedValue(wallet),
      }),
      create: jest.fn((_e: unknown, data: unknown) => data),
      save: jest.fn((_e: unknown, data: Record<string, unknown>) => ({
        id: 'tx-1',
        ledgerSeq: '1',
        createdAt: new Date(),
        ...data,
      })),
    };
    const dataSource = {
      transaction: jest.fn((cb: (m: typeof manager) => Promise<unknown>) =>
        cb(manager),
      ),
    };

    const service = new FinanceService(
      {} as Repository<Wallet>,
      {} as Repository<PaymentTransaction>,
      {} as Repository<WalletTransaction>,
      dataSource as unknown as DataSource,
      idempotencyService as unknown as IdempotencyService,
      {} as CryptoService,
      auditService as unknown as AuditService,
    );

    return { service, wallet, idempotencyService, auditService, manager };
  };

  it('credits wallet and records ADMIN_ADJUSTMENT ledger + audit', async () => {
    const { service, wallet, auditService, manager } = createService('10000');
    manager.findOne
      .mockResolvedValueOnce({ id: 'user-1' }) // target Account
      .mockResolvedValueOnce(null) // existing WalletTransaction
      .mockResolvedValueOnce(null); // committed check

    const res = await service.adjustBalance(
      'admin-1',
      'user-1',
      { direction: 'CREDIT', amount: '5000', reason: 'Manual bonus' },
      'idem-key-1',
    );

    expect(wallet.balance).toBe('15000.0000');
    expect(res).toHaveProperty('walletTransaction.purpose', 'ADMIN_ADJUSTMENT');
    expect(auditService.log).toHaveBeenCalledTimes(1);
  });

  it('throws 422 INSUFFICIENT_FUNDS when debiting more than balance', async () => {
    const { service, wallet, manager } = createService('1000');
    manager.findOne
      .mockResolvedValueOnce({ id: 'user-1' })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);

    await expect(
      service.adjustBalance(
        'admin-1',
        'user-1',
        { direction: 'DEBIT', amount: '5000', reason: 'Manual deduction' },
        'idem-key-2',
      ),
    ).rejects.toThrow(UnprocessableEntityException);
  });

  it('throws 404 when target account does not exist', async () => {
    const { service, manager } = createService();
    manager.findOne.mockResolvedValueOnce(null);

    await expect(
      service.adjustBalance(
        'admin-1',
        'missing-user',
        { direction: 'CREDIT', amount: '5000', reason: 'Manual bonus' },
        'idem-key-3',
      ),
    ).rejects.toThrow(NotFoundException);
  });

  it('replays idempotently without mutating wallet', async () => {
    const { service, idempotencyService, manager } = createService();
    idempotencyService.begin.mockResolvedValueOnce({
      state: 'REPLAY',
      record: { responseBody: { walletTransaction: { id: 'tx-cached' } } },
    });

    const res = await service.adjustBalance(
      'admin-1',
      'user-1',
      { direction: 'CREDIT', amount: '5000', reason: 'Manual bonus' },
      'idem-key-1',
    );
    expect(res).toEqual({ walletTransaction: { id: 'tx-cached' } });
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('requires Idempotency-Key header', async () => {
    const { service } = createService();
    await expect(
      service.adjustBalance('admin-1', 'user-1', {
        direction: 'CREDIT',
        amount: '5000',
        reason: 'Manual bonus',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
