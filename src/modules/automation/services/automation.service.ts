import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { timingSafeEqual } from 'crypto';
import { DataSource, FindOptionsWhere, Repository } from 'typeorm';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { formatMoney, multiplyMoney } from '../../../common/utils/money';
import { Order } from '../../commerce/entities/order.entity';
import { OrderStatus } from '../../commerce/enums/order-status.enum';
import { OrderType } from '../../commerce/enums/order-type.enum';
import { PaymentMethod } from '../../commerce/enums/payment-method.enum';
import { PaymentStatus } from '../../commerce/enums/payment-status.enum';
import { FinanceService } from '../../finance/services/finance.service';
import { IntegrationEndpoint } from '../../integration/entities/integration-endpoint.entity';
import { AuditService } from '../../system/services/audit.service';
import { IdempotencyService } from '../../system/services/idempotency.service';
import { OutboxService } from '../../system/services/outbox.service';
import {
  CreateSupportCodeRequestDto,
  QuerySupportCodeRequestsDto,
  ToolCallbackDto,
} from '../dto/automation.dto';
import { SupportCodeRequest } from '../entities/support-code-request.entity';
import { SupportDispatch } from '../entities/support-dispatch.entity';
import { SupportCodeRequestStatus } from '../enums/support-code-request-status.enum';
import { SupportDispatchStatus } from '../enums/support-dispatch-status.enum';

@Injectable()
export class AutomationService {
  constructor(
    @InjectRepository(SupportCodeRequest)
    private readonly requestRepository: Repository<SupportCodeRequest>,
    @InjectRepository(SupportDispatch)
    private readonly dispatchRepository: Repository<SupportDispatch>,
    @InjectRepository(IntegrationEndpoint)
    private readonly endpointRepository: Repository<IntegrationEndpoint>,
    private readonly cryptoService: CryptoService,
    private readonly financeService: FinanceService,
    private readonly idempotencyService: IdempotencyService,
    private readonly outboxService: OutboxService,
    private readonly auditService: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  async createRequest(accountId: string, dto: CreateSupportCodeRequestDto) {
    const trimmed = dto.code.trim();
    const codeHash = this.cryptoService.hashLookup(trimmed);
    const encryptedCode = this.cryptoService.encryptJson({ code: trimmed });

    const saved = await this.requestRepository.save(
      this.requestRepository.create({
        accountId,
        codeHash,
        encryptedCode,
        quantity: dto.quantity,
        status: SupportCodeRequestStatus.ACTIVE,
        resultFlags: [],
        submittedAt: new Date(),
      }),
    );

    return { supportCodeRequest: { id: saved.id } };
  }

  async listUserRequests(
    accountId: string,
    query: QuerySupportCodeRequestsDto,
  ) {
    return this.listRequests({ ...query, accountId });
  }

  async listAdminRequests(query: QuerySupportCodeRequestsDto) {
    return this.listRequests(query);
  }

  private async listRequests(query: QuerySupportCodeRequestsDto) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const pageSize = query.pageSize && query.pageSize > 0 ? query.pageSize : 20;
    const where: FindOptionsWhere<SupportCodeRequest> = {};
    if (query.accountId) where.accountId = query.accountId;
    if (query.status) where.status = query.status;

    const [items, total] = await this.requestRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return {
      items: items.map((item) => this.toSafeResponse(item)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async getUserRequest(accountId: string, id: string) {
    const request = await this.requestRepository.findOne({
      where: { id },
      relations: { dispatches: true },
    });
    if (!request) {
      throw this.notFound('Support code request not found.');
    }
    if (request.accountId !== accountId) {
      throw new ForbiddenException({
        success: false,
        data: null,
        message: 'Access denied.',
        errorCode: 'FORBIDDEN',
      });
    }
    return { supportCodeRequest: this.toSafeResponse(request, true) };
  }

  async getAdminRequest(id: string) {
    const request = await this.requestRepository.findOne({
      where: { id },
      relations: { dispatches: true },
    });
    if (!request) {
      throw this.notFound('Support code request not found.');
    }
    return { supportCodeRequest: this.toSafeResponse(request, true) };
  }

  async payRequest(accountId: string, id: string, idempotencyKey?: string) {
    if (!idempotencyKey) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Idempotency-Key header is required.',
        errorCode: 'IDEMPOTENCY_KEY_REQUIRED',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      const requestHash = this.idempotencyService.hash({ id, accountId });
      const idempotency = await this.idempotencyService.begin(
        manager,
        'support-code-pay',
        idempotencyKey,
        requestHash,
        accountId,
      );
      if (idempotency.state === 'REPLAY') {
        return idempotency.record.responseBody;
      }

      const request = await manager.findOne(SupportCodeRequest, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!request) {
        throw this.notFound('Support code request not found.');
      }
      if (request.accountId !== accountId) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: 'Access denied.',
          errorCode: 'FORBIDDEN',
        });
      }
      if (request.status !== SupportCodeRequestStatus.ACTIVE) {
        throw new ConflictException({
          success: false,
          data: null,
          message: `Support code request cannot be paid in status ${request.status}.`,
          errorCode: 'CONFLICT',
        });
      }

      const unitPrice = process.env.SUPPORT_CODE_UNIT_PRICE || '1000';
      const totalAmount = formatMoney(
        multiplyMoney(unitPrice, request.quantity),
      );
      const now = new Date();

      const order = await manager.save(
        Order,
        manager.create(Order, {
          accountId,
          orderType: OrderType.SUPPORT_CODE,
          status: OrderStatus.PROCESSING,
          orderStatus: OrderStatus.PROCESSING,
          paymentStatus: PaymentStatus.PAID,
          paymentMethod: PaymentMethod.WALLET,
          currency: 'VND',
          subtotalAmount: totalAmount,
          discountAmount: '0',
          totalAmount,
          paidAt: now,
        }),
      );

      await this.financeService.debit(manager, {
        accountId,
        amount: totalAmount,
        currency: 'VND',
        purpose: 'SUPPORT_CODE_ORDER',
        idempotencyKey: `support-code-order:${request.id}`,
        orderId: order.id,
        description: `Payment for support code request ${request.id}`,
      });

      const activeEndpoints = await manager.find(IntegrationEndpoint, {
        where: { isActive: true },
        order: { priority: 'ASC', createdAt: 'ASC' },
      });

      for (let i = 0; i < activeEndpoints.length; i += 1) {
        const endpoint = activeEndpoints[i];
        await manager.save(
          SupportDispatch,
          manager.create(SupportDispatch, {
            requestId: request.id,
            endpointId: endpoint.id,
            sequence: i,
            status: SupportDispatchStatus.PENDING,
            externalRequestId: `${request.id}:${endpoint.id}`,
          }),
        );
      }

      request.orderId = order.id;
      request.status = SupportCodeRequestStatus.PROCESSING;
      request.paidAt = now;
      await manager.save(SupportCodeRequest, request);

      await this.outboxService.enqueue(manager, {
        aggregateType: 'SUPPORT_CODE_REQUEST',
        aggregateId: request.id,
        eventType: 'SUPPORT_CODE_DISPATCH',
        payload: {
          requestId: request.id,
          orderId: order.id,
        },
        idempotencyKey: `support-code-dispatch:${request.id}`,
      });

      const response = { order: { id: order.id } };
      await this.idempotencyService.complete(
        manager,
        idempotency.record,
        response,
      );
      return response;
    });
  }

  async handleToolCallback(
    endpointCode: string,
    dto: ToolCallbackDto,
    rawBody: Buffer | string,
    timestampHeader?: string,
    signatureHeader?: string,
    idempotencyKey?: string,
  ) {
    const endpoint = await this.endpointRepository.findOne({
      where: { code: endpointCode },
    });
    if (!endpoint) {
      throw this.notFound(`Integration endpoint ${endpointCode} not found.`);
    }

    const providedSignature = signatureHeader || dto.signature;
    let endpointSecret: string | undefined;
    if (endpoint.encryptedCredentials) {
      const creds = this.cryptoService.decryptJson<Record<string, unknown>>(
        endpoint.encryptedCredentials,
      );
      if (typeof creds.secret === 'string') {
        endpointSecret = creds.secret;
      }
    }

    const isSignatureValid = endpointSecret
      ? this.verifyEndpointHmac(
          rawBody,
          timestampHeader,
          providedSignature,
          endpointSecret,
        )
      : this.cryptoService.verifyHmac(
          rawBody,
          timestampHeader,
          providedSignature,
        );

    if (!isSignatureValid) {
      throw new UnauthorizedException({
        success: false,
        data: null,
        message: 'Invalid callback signature.',
        errorCode: 'INVALID_SIGNATURE',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      if (idempotencyKey) {
        const requestHash = this.idempotencyService.hash(dto);
        const idempotency = await this.idempotencyService.begin(
          manager,
          `tool-callback:${endpoint.code}`,
          idempotencyKey,
          requestHash,
        );
        if (idempotency.state === 'REPLAY') {
          return idempotency.record.responseBody;
        }
      }

      const dispatch = await manager.findOne(SupportDispatch, {
        where: {
          externalRequestId: dto.externalRequestId,
          endpointId: endpoint.id,
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (!dispatch) {
        throw this.notFound('Dispatch not found.');
      }

      // Idempotent if callback already processed for this dispatch.
      if (
        dispatch.status === SupportDispatchStatus.SUCCEEDED ||
        dispatch.status === SupportDispatchStatus.FAILED
      ) {
        return { callbackResult: { id: dispatch.id } };
      }

      dispatch.status = dto.success
        ? SupportDispatchStatus.SUCCEEDED
        : SupportDispatchStatus.FAILED;
      dispatch.result = dto.success;
      dispatch.callbackReceivedAt = new Date();
      dispatch.lastError = dto.errorMessage || null;
      await manager.save(SupportDispatch, dispatch);

      const request = await manager.findOne(SupportCodeRequest, {
        where: { id: dispatch.requestId },
        lock: { mode: 'pessimistic_write' },
      });
      if (request) {
        const allDispatches = await manager.find(SupportDispatch, {
          where: { requestId: request.id },
          order: { sequence: 'ASC' },
        });
        const completedDispatches = allDispatches.filter(
          (d) =>
            d.status === SupportDispatchStatus.SUCCEEDED ||
            d.status === SupportDispatchStatus.FAILED,
        );

        request.resultFlags = completedDispatches.map(
          (d) => d.status === SupportDispatchStatus.SUCCEEDED,
        );

        if (
          allDispatches.length > 0 &&
          allDispatches.every(
            (d) =>
              d.status === SupportDispatchStatus.SUCCEEDED ||
              d.status === SupportDispatchStatus.FAILED ||
              d.status === SupportDispatchStatus.CANCELLED,
          )
        ) {
          const anySuccess = allDispatches.some(
            (d) => d.status === SupportDispatchStatus.SUCCEEDED,
          );
          const allSuccess = allDispatches.every(
            (d) => d.status === SupportDispatchStatus.SUCCEEDED,
          );
          request.status = allSuccess
            ? SupportCodeRequestStatus.SUCCESS
            : anySuccess
              ? SupportCodeRequestStatus.PARTIAL_SUCCESS
              : SupportCodeRequestStatus.FAILED;
          request.completedAt = new Date();
        }

        await manager.save(SupportCodeRequest, request);
      }

      return { callbackResult: { id: dispatch.id } };
    });
  }

  async retryRequest(
    adminAccountId: string,
    id: string,
    ipAddress?: string | null,
  ) {
    const outboxEvent = await this.dataSource.transaction(async (manager) => {
      const request = await manager.findOne(SupportCodeRequest, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!request) {
        throw this.notFound('Support code request not found.');
      }
      if (
        request.status !== SupportCodeRequestStatus.FAILED &&
        request.status !== SupportCodeRequestStatus.PARTIAL_SUCCESS
      ) {
        throw new ConflictException({
          success: false,
          data: null,
          message: `Cannot retry request in status ${request.status}.`,
          errorCode: 'CONFLICT',
        });
      }

      const dispatches = await manager.find(SupportDispatch, {
        where: { requestId: request.id },
        lock: { mode: 'pessimistic_write' },
      });
      const retryIds: string[] = [];
      for (const dispatch of dispatches) {
        if (dispatch.status === SupportDispatchStatus.FAILED) {
          dispatch.status = SupportDispatchStatus.PENDING;
          dispatch.lastError = null;
          await manager.save(SupportDispatch, dispatch);
          retryIds.push(dispatch.id);
        }
      }

      request.status = SupportCodeRequestStatus.PROCESSING;
      request.completedAt = null;
      await manager.save(SupportCodeRequest, request);

      const enqueued = await this.outboxService.enqueue(manager, {
        aggregateType: 'SUPPORT_CODE_REQUEST',
        aggregateId: request.id,
        eventType: 'SUPPORT_CODE_RETRY_DISPATCH',
        payload: {
          requestId: request.id,
          dispatchIds: retryIds,
        },
        idempotencyKey: `support-code-retry:${request.id}:${Date.now()}`,
      });

      await this.auditService.log({
        adminAccountId,
        action: 'SUPPORT_CODE_REQUEST_RETRIED',
        targetType: 'SUPPORT_CODE_REQUEST',
        targetId: request.id,
        metadata: { retriedDispatchCount: retryIds.length },
        ipAddress,
        manager,
      });

      return enqueued;
    });

    return {
      supportCodeRequest: {
        id,
        outboxEventId: outboxEvent.id,
      },
    };
  }

  private verifyEndpointHmac(
    body: Buffer | string,
    timestamp: string | undefined,
    signature: string | undefined,
    secret: string,
    toleranceMs = 5 * 60 * 1000,
  ): boolean {
    if (!timestamp || !signature) {
      return false;
    }
    const ts = Number(timestamp);
    if (!Number.isFinite(ts) || Math.abs(Date.now() - ts) > toleranceMs) {
      return false;
    }
    const expected = this.cryptoService.signHmac(body, timestamp, secret);
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signature, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  toSafeResponse(request: SupportCodeRequest, includeDispatches = false) {
    return {
      id: request.id,
      accountId: request.accountId,
      orderId: request.orderId ?? null,
      quantity: request.quantity,
      status: request.status,
      resultFlags: request.resultFlags,
      submittedAt: request.submittedAt,
      paidAt: request.paidAt ?? null,
      completedAt: request.completedAt ?? null,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
      ...(includeDispatches ? { dispatches: request.dispatches ?? [] } : {}),
    };
  }

  private notFound(message: string) {
    return new NotFoundException({
      success: false,
      data: null,
      message,
      errorCode: 'NOT_FOUND',
    });
  }
}
