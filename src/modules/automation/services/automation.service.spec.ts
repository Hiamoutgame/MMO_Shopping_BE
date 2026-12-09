import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { DataSource, Repository } from 'typeorm';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { FinanceService } from '../../finance/services/finance.service';
import { IntegrationEndpoint } from '../../integration/entities/integration-endpoint.entity';
import { AuditService } from '../../system/services/audit.service';
import { IdempotencyService } from '../../system/services/idempotency.service';
import { OutboxService } from '../../system/services/outbox.service';
import { SupportCodeRequest } from '../entities/support-code-request.entity';
import { SupportDispatch } from '../entities/support-dispatch.entity';
import { SupportCodeRequestStatus } from '../enums/support-code-request-status.enum';
import { SupportDispatchStatus } from '../enums/support-dispatch-status.enum';
import { AutomationService } from './automation.service';

describe('AutomationService', () => {
  const createService = () => {
    const requestRepo = {
      create: jest.fn((data: unknown) => data),
      save: jest.fn((data: Record<string, unknown>) => ({
        id: 'req-1',
        ...data,
      })),
      findAndCount: jest.fn(),
      findOne: jest.fn(),
    };
    const dispatchRepo = {};
    const endpointRepo = {
      findOne: jest.fn(),
    };
    const cryptoService = {
      hashLookup: jest.fn().mockReturnValue('hash-123'),
      encryptJson: jest.fn().mockReturnValue('v1:enc'),
      decryptJson: jest.fn().mockReturnValue({ secret: 'endpoint-secret' }),
      signHmac: jest
        .fn()
        .mockImplementation(
          (body: Buffer | string, ts: string, secret: string) =>
            createHmac('sha256', secret)
              .update(`${ts}.`)
              .update(body)
              .digest('hex'),
        ),
      verifyHmac: jest.fn().mockReturnValue(false),
    };
    const financeService = {
      debit: jest.fn().mockResolvedValue({ id: 'wtx-1' }),
    };
    const idempotencyService = {
      hash: jest.fn().mockReturnValue('req-hash'),
      begin: jest.fn().mockResolvedValue({
        state: 'NEW',
        record: { id: 'idem-1' },
      }),
      complete: jest.fn().mockResolvedValue(undefined),
    };
    const outboxService = {
      enqueue: jest.fn().mockResolvedValue({ id: 'outbox-1' }),
    };
    const auditService = {
      log: jest.fn().mockResolvedValue(undefined),
    };
    const manager = {
      findOne: jest.fn(),
      find: jest.fn(),
      create: jest.fn((_e: unknown, data: unknown) => data),
      save: jest.fn((_e: unknown, data: Record<string, unknown>) => ({
        id: 'saved-1',
        ...data,
      })),
    };
    const dataSource = {
      transaction: jest.fn((cb: (m: typeof manager) => Promise<unknown>) =>
        cb(manager),
      ),
    };

    const service = new AutomationService(
      requestRepo as unknown as Repository<SupportCodeRequest>,
      dispatchRepo as unknown as Repository<SupportDispatch>,
      endpointRepo as unknown as Repository<IntegrationEndpoint>,
      cryptoService as unknown as CryptoService,
      financeService as unknown as FinanceService,
      idempotencyService as unknown as IdempotencyService,
      outboxService as unknown as OutboxService,
      auditService as unknown as AuditService,
      dataSource as unknown as DataSource,
    );

    return {
      service,
      requestRepo,
      endpointRepo,
      financeService,
      idempotencyService,
      outboxService,
      auditService,
      manager,
    };
  };

  it('prevents user B from viewing user A support code request', async () => {
    const { service, requestRepo } = createService();
    requestRepo.findOne.mockResolvedValue({
      id: 'req-1',
      accountId: 'user-A',
    });

    await expect(service.getUserRequest('user-B', 'req-1')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('replays payRequest idempotently without double-debiting wallet', async () => {
    const { service, idempotencyService, financeService } = createService();
    idempotencyService.begin.mockResolvedValueOnce({
      state: 'REPLAY',
      record: { responseBody: { order: { id: 'order-1' } } },
    });

    const result = await service.payRequest('user-A', 'req-1', 'idem-key-1');
    expect(result).toEqual({ order: { id: 'order-1' } });
    expect(financeService.debit).not.toHaveBeenCalled();
  });

  it('debits wallet and enqueues outbox event when paying ACTIVE request', async () => {
    const { service, manager, financeService, outboxService } = createService();
    const request = {
      id: 'req-1',
      accountId: 'user-A',
      quantity: 2,
      status: SupportCodeRequestStatus.ACTIVE,
    };
    manager.findOne.mockResolvedValueOnce(request);
    manager.find.mockResolvedValueOnce([{ id: 'ep-1', priority: 1 }]);

    const res = await service.payRequest('user-A', 'req-1', 'idem-key-2');
    expect(res).toHaveProperty('order.id');
    expect(financeService.debit).toHaveBeenCalledTimes(1);
    expect(outboxService.enqueue).toHaveBeenCalledTimes(1);
    expect(request.status).toBe(SupportCodeRequestStatus.PROCESSING);
  });

  it('rejects callback with invalid HMAC signature and updates dispatch/request on valid signature', async () => {
    const { service, endpointRepo, manager } = createService();
    endpointRepo.findOne.mockResolvedValue({
      id: 'ep-1',
      code: 'TOOL_1',
      encryptedCredentials: 'v1:enc',
    });

    await expect(
      service.handleToolCallback(
        'TOOL_1',
        { externalRequestId: 'req-1:ep-1', success: true },
        '{}',
        String(Date.now()),
        'bad-sig',
      ),
    ).rejects.toThrow(UnauthorizedException);

    const ts = String(Date.now());
    const body = JSON.stringify({
      externalRequestId: 'req-1:ep-1',
      success: true,
    });
    const validSig = createHmac('sha256', 'endpoint-secret')
      .update(`${ts}.`)
      .update(body)
      .digest('hex');

    const dispatch = {
      id: 'disp-1',
      requestId: 'req-1',
      endpointId: 'ep-1',
      status: SupportDispatchStatus.SENT,
    };
    const request = {
      id: 'req-1',
      status: SupportCodeRequestStatus.PROCESSING,
      resultFlags: [] as boolean[],
    };

    manager.findOne
      .mockResolvedValueOnce(dispatch)
      .mockResolvedValueOnce(request);
    manager.find.mockResolvedValueOnce([
      { ...dispatch, status: SupportDispatchStatus.SUCCEEDED },
    ]);

    const res = await service.handleToolCallback(
      'TOOL_1',
      { externalRequestId: 'req-1:ep-1', success: true },
      body,
      ts,
      validSig,
    );

    expect(res).toEqual({ callbackResult: { id: 'disp-1' } });
    expect(request.status).toBe(SupportCodeRequestStatus.SUCCESS);
    expect(request.resultFlags).toEqual([true]);
  });

  it('retries failed dispatches via outbox and logs audit', async () => {
    const { service, manager, outboxService, auditService } = createService();
    const request = {
      id: 'req-1',
      status: SupportCodeRequestStatus.PARTIAL_SUCCESS,
    };
    const failedDispatch = {
      id: 'disp-2',
      requestId: 'req-1',
      status: SupportDispatchStatus.FAILED,
      lastError: 'timeout',
    };
    manager.findOne.mockResolvedValueOnce(request);
    manager.find.mockResolvedValueOnce([failedDispatch]);

    const res = await service.retryRequest('admin-1', 'req-1');
    expect(res.supportCodeRequest.outboxEventId).toBe('outbox-1');
    expect(failedDispatch.status).toBe(SupportDispatchStatus.PENDING);
    expect(outboxService.enqueue).toHaveBeenCalledTimes(1);
    expect(auditService.log).toHaveBeenCalledTimes(1);
  });
});
