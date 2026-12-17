import {
  BadRequestException,
  ConflictException,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { of, throwError } from 'rxjs';
import { redactSecrets } from '../../../common/utils/redact';
import { ProductStatus } from '../../catalog/enums/product-status.enum';
import { OrderStatus } from '../../commerce/enums/order-status.enum';
import { PaymentMethod } from '../../commerce/enums/payment-method.enum';
import { PaymentStatus } from '../../commerce/enums/payment-status.enum';
import { AccountStatus } from '../../identity/enums/account-status.enum';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { CreatePartnerOrderDto } from '../dto/partner-commerce.dto';
import { PartnerScope } from '../enums/partner-scope.enum';
import { PartnerApiKeyGuard } from '../guards/partner-api-key.guard';
import { PartnerRequestLogInterceptor } from '../interceptors/partner-request-log.interceptor';
import { isIpAllowed, isValidWhitelistEntry } from '../utils/ip-match.util';
import { buildPartnerOpenApiSpec } from '../utils/partner-openapi.util';
import { PartnerAccessService } from './partner-access.service';
import { PartnerApiKeyService } from './partner-api-key.service';
import { PartnerCommerceService } from './partner-commerce.service';
import { PartnerRateLimitService } from './partner-rate-limit.service';

describe('Partner API V1 Module', () => {
  describe('redactSecrets & OpenAPI & IP matching', () => {
    it('should redact partner API key sensitive fields', () => {
      const sanitized = redactSecrets({
        'x-api-key': 'mmo_live_secret_123',
        keyHash: 'abcd1234',
        plainKey: 'mmo_live_plain',
        rawKey: 'mmo_live_raw',
        apiKey: 'mmo_live_api',
        safeField: 'visible',
      }) as Record<string, unknown>;

      expect(sanitized['x-api-key']).toBe('[REDACTED]');
      expect(sanitized.keyHash).toBe('[REDACTED]');
      expect(sanitized.plainKey).toBe('[REDACTED]');
      expect(sanitized.rawKey).toBe('[REDACTED]');
      expect(sanitized.apiKey).toBe('[REDACTED]');
      expect(sanitized.safeField).toBe('visible');
    });

    it('should match exact IPv4, ::ffff: mapped IPv6, CIDR, and IPv6', () => {
      expect(isIpAllowed('1.2.3.4', [])).toBe(true);
      expect(isIpAllowed('1.2.3.4', ['1.2.3.4'])).toBe(true);
      expect(isIpAllowed('::ffff:1.2.3.4', ['1.2.3.4'])).toBe(true);
      expect(isIpAllowed('10.0.0.42', ['10.0.0.0/24'])).toBe(true);
      expect(isIpAllowed('10.0.1.42', ['10.0.0.0/24'])).toBe(false);
      expect(isIpAllowed('2001:db8::1', ['2001:DB8::1'])).toBe(true);
      expect(isValidWhitelistEntry('192.168.1.0/24')).toBe(true);
      expect(isValidWhitelistEntry('999.999.999.999')).toBe(false);
      expect(isValidWhitelistEntry('10.0.0.0/99')).toBe(false);
    });

    it('should build valid OpenAPI 3.0.3 spec for Partner API V1', () => {
      const spec = buildPartnerOpenApiSpec();
      expect(spec.openapi).toBe('3.0.3');
      expect(spec.components.securitySchemes.PartnerApiKey.name).toBe(
        'X-API-Key',
      );
      expect(spec.paths['/products']).toBeDefined();
      expect(spec.paths['/inventory']).toBeDefined();
      expect(spec.paths['/orders'].post).toBeDefined();
      expect(spec.paths['/orders/{id}/delivery'].get).toBeDefined();
    });
  });

  describe('PartnerAccessService (Admin)', () => {
    const createAccessService = () => {
      const manager = {
        findOne: jest.fn(),
        create: jest.fn((_e: unknown, data: Record<string, unknown>) => ({
          id: 'access-1',
          ...data,
        })),
        save: jest.fn((_e: unknown, data: Record<string, unknown>) =>
          Promise.resolve({
            id: 'access-1',
            createdAt: new Date(),
            updatedAt: new Date(),
            ...data,
          }),
        ),
      };
      const partnerAccessRepository = { createQueryBuilder: jest.fn() };
      const partnerApiKeyRepository = { createQueryBuilder: jest.fn() };
      const partnerRequestLogRepository = { createQueryBuilder: jest.fn() };
      const orderRepository = { createQueryBuilder: jest.fn() };
      const dataSource = {
        transaction: jest.fn((cb: (m: typeof manager) => unknown) =>
          cb(manager),
        ),
      };
      const auditService = { log: jest.fn().mockResolvedValue(undefined) };

      const service = new PartnerAccessService(
        partnerAccessRepository as never,
        partnerApiKeyRepository as never,
        partnerRequestLogRepository as never,
        orderRepository as never,
        dataSource as never,
        auditService as never,
      );

      return {
        service,
        manager,
        orderRepository,
        auditService,
      };
    };

    it('should reject granting partner access to ADMIN accounts', async () => {
      const { service, manager } = createAccessService();
      manager.findOne.mockResolvedValueOnce({
        id: 'admin-1',
        role: { code: 'ADMIN' },
      });

      await expect(
        service.updateAccess(
          'admin-1',
          { enabled: true, allowedScopes: [PartnerScope.PRODUCTS_READ] },
          'super-admin',
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should grant partner access to USER and record audit log', async () => {
      const { service, manager, auditService } = createAccessService();
      manager.findOne
        .mockResolvedValueOnce({
          id: 'user-1',
          email: 'partner@test.com',
          name: 'Partner',
          status: AccountStatus.ACTIVE,
          role: { code: 'USER' },
        })
        .mockResolvedValueOnce(null);

      const res = await service.updateAccess(
        'user-1',
        {
          enabled: true,
          allowedScopes: [
            PartnerScope.PRODUCTS_READ,
            PartnerScope.ORDERS_WRITE,
          ],
          ipWhitelist: ['10.0.0.0/24'],
          rateLimitPerMinute: 120,
          maxActiveKeys: 5,
          note: 'VIP partner',
        },
        'admin-1',
        '127.0.0.1',
      );

      expect(res.access.enabled).toBe(true);
      expect(res.access.allowedScopes).toEqual([
        PartnerScope.PRODUCTS_READ,
        PartnerScope.ORDERS_WRITE,
      ]);
      expect(res.access.rateLimitPerMinute).toBe(120);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          adminAccountId: 'admin-1',
          action: 'PARTNER_ACCESS_UPDATED',
          targetType: 'PartnerAccess',
        }),
      );
    });

    it('should compute partner revenue report using decimal string math', async () => {
      const { service, orderRepository } = createAccessService();
      const qb = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn().mockResolvedValue([
          {
            accountId: 'user-1',
            account: { email: 'p@test.com', name: 'P' },
            totalAmount: '100000.0000',
            refundedAmount: '25000.0000',
          },
          {
            accountId: 'user-1',
            account: { email: 'p@test.com', name: 'P' },
            totalAmount: '50000.0000',
            refundedAmount: '0.0000',
          },
        ]),
      };
      orderRepository.createQueryBuilder.mockReturnValue(qb);

      const report = await service.getReport({});
      expect(report.totalOrders).toBe(2);
      expect(report.grossAmount).toBe('150000.0000');
      expect(report.refundedAmount).toBe('25000.0000');
      expect(report.netAmount).toBe('125000.0000');
      expect(report.currency).toBe('VND');
    });
  });

  describe('PartnerApiKeyService (User Portal)', () => {
    const createKeyService = () => {
      const countQb = {
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getCount: jest.fn().mockResolvedValue(0),
      };
      const manager = {
        findOne: jest.fn(),
        create: jest.fn((_e: unknown, data: Record<string, unknown>) => ({
          id: 'key-new',
          createdAt: new Date(),
          updatedAt: new Date(),
          ...data,
        })),
        save: jest.fn((_e: unknown, data: Record<string, unknown>) =>
          Promise.resolve(data),
        ),
        getRepository: jest.fn(() => ({
          createQueryBuilder: jest.fn(() => countQb),
        })),
      };
      const partnerAccessRepository = { findOne: jest.fn() };
      const partnerApiKeyRepository = {
        find: jest.fn(),
        findOne: jest.fn(),
        save: jest.fn(),
        createQueryBuilder: jest.fn(() => countQb),
      };
      const dataSource = {
        transaction: jest.fn((cb: (m: typeof manager) => unknown) =>
          cb(manager),
        ),
      };

      const service = new PartnerApiKeyService(
        partnerAccessRepository as never,
        partnerApiKeyRepository as never,
        {} as never,
        {} as never,
        {} as never,
        dataSource as never,
      );

      return {
        service,
        manager,
        countQb,
        partnerAccessRepository,
        partnerApiKeyRepository,
      };
    };

    it('should return disabled default access when PartnerAccess row does not exist', async () => {
      const { service, partnerAccessRepository } = createKeyService();
      partnerAccessRepository.findOne.mockResolvedValue(null);

      const result = await service.getMyAccess('user-1');
      expect(result.access.enabled).toBe(false);
      expect(result.access.allowedScopes).toEqual([]);
      expect((result.access as Record<string, unknown>).note).toBeUndefined();
    });

    it('should create mmo_live_ API key hashed with SHA-256 and enforce maxActiveKeys', async () => {
      const { service, manager, countQb } = createKeyService();
      manager.findOne.mockResolvedValue({
        accountId: 'user-1',
        enabled: true,
        allowedScopes: [PartnerScope.PRODUCTS_READ, PartnerScope.ORDERS_WRITE],
        maxActiveKeys: 2,
      });
      countQb.getCount.mockResolvedValueOnce(1);

      const created = await service.createMyKey('user-1', {
        name: 'Primary Integration',
        scopes: [PartnerScope.PRODUCTS_READ],
      });

      expect(created.apiKey.startsWith('mmo_live_')).toBe(true);
      expect(created.key.keyPrefix).toBe(created.apiKey.slice(0, 16));
      expect((created.key as Record<string, unknown>).keyHash).toBeUndefined();
      expect(manager.create).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          keyHash: service.hashApiKey(created.apiKey),
        }),
      );

      // Next call hits maxActiveKeys
      countQb.getCount.mockResolvedValueOnce(2);
      await expect(
        service.createMyKey('user-1', {
          name: 'Third Key',
          scopes: [PartnerScope.PRODUCTS_READ],
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('should reject disallowed scopes on key creation', async () => {
      const { service, manager } = createKeyService();
      manager.findOne.mockResolvedValue({
        accountId: 'user-1',
        enabled: true,
        allowedScopes: [PartnerScope.PRODUCTS_READ],
        maxActiveKeys: 3,
      });

      await expect(
        service.createMyKey('user-1', {
          name: 'Bad Scope',
          scopes: [PartnerScope.ORDERS_WRITE],
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should rotate active key and reject revoked key rotation', async () => {
      const { service, manager } = createKeyService();
      const access = {
        accountId: 'user-1',
        enabled: true,
        allowedScopes: [PartnerScope.PRODUCTS_READ],
      };
      const oldKey = {
        id: 'key-old',
        accountId: 'user-1',
        name: 'Bot',
        scopes: [PartnerScope.PRODUCTS_READ],
        isActive: true,
        revokedAt: null,
        expiresAt: null,
      };
      manager.findOne
        .mockResolvedValueOnce(access)
        .mockResolvedValueOnce(oldKey);

      const rotated = await service.rotateMyKey('user-1', 'key-old');
      expect(rotated.revokedKeyId).toBe('key-old');
      expect(oldKey.isActive).toBe(false);
      expect(rotated.apiKey.startsWith('mmo_live_')).toBe(true);
      expect(rotated.key.rotatedFromKeyId).toBe('key-old');

      manager.findOne
        .mockResolvedValueOnce(access)
        .mockResolvedValueOnce({ ...oldKey, isActive: false });
      await expect(service.rotateMyKey('user-1', 'key-old')).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('PartnerRateLimitService & PartnerApiKeyGuard & PartnerRequestLogInterceptor', () => {
    it('should enforce rate limit and set Retry-After header', async () => {
      const rateLimitService = new PartnerRateLimitService(undefined);
      const res = { setHeader: jest.fn() };

      await rateLimitService.consume('key-1', 2, res as never);
      await rateLimitService.consume('key-1', 2, res as never);
      await expect(
        rateLimitService.consume('key-1', 2, res as never),
      ).rejects.toThrow(HttpException);
      expect(res.setHeader).toHaveBeenCalledWith(
        'Retry-After',
        expect.any(String),
      );
    });

    it('should reject missing, revoked, IP-blocked, insufficient-scope keys and allow valid requests', async () => {
      const reflector = {
        getAllAndOverride: jest.fn().mockReturnValue(PartnerScope.ORDERS_WRITE),
      } as unknown as Reflector;
      const keyRepo = {
        findOne: jest.fn(),
        update: jest.fn().mockResolvedValue(undefined),
      };
      const accessRepo = { findOne: jest.fn() };
      const accountRepo = { findOne: jest.fn() };
      const keyService = {
        hashApiKey: jest.fn((raw: string) => `hash:${raw}`),
      };
      const rateLimitService = {
        consume: jest.fn().mockResolvedValue(undefined),
      };
      const logRepo = {
        create: jest.fn((d: unknown) => d),
        save: jest.fn().mockResolvedValue(undefined),
      };

      const guard = new PartnerApiKeyGuard(
        reflector,
        keyRepo as never,
        accessRepo as never,
        accountRepo as never,
        keyService as never,
        rateLimitService as never,
        logRepo as never,
      );

      const makeCtx = (headers: Record<string, string>, ip = '10.0.0.5') => {
        const req: Record<string, unknown> = {
          headers,
          ip,
          method: 'POST',
          originalUrl: '/api/v1/partner/orders',
        };
        const res = { setHeader: jest.fn() };
        return {
          req,
          ctx: {
            switchToHttp: () => ({
              getRequest: () => req,
              getResponse: () => res,
            }),
            getHandler: () => ({}),
            getClass: () => ({}),
          } as unknown as ExecutionContext,
        };
      };

      // Missing header
      await expect(guard.canActivate(makeCtx({}).ctx)).rejects.toThrow(
        UnauthorizedException,
      );

      // Revoked key
      keyRepo.findOne.mockResolvedValueOnce({
        id: 'k1',
        accountId: 'u1',
        keyPrefix: 'mmo_live_1234',
        isActive: false,
        revokedAt: new Date(),
      });
      await expect(
        guard.canActivate(makeCtx({ 'x-api-key': 'mmo_live_abc' }).ctx),
      ).rejects.toThrow(UnauthorizedException);
      expect(logRepo.save).toHaveBeenCalled();

      // IP blocked
      keyRepo.findOne.mockResolvedValueOnce({
        id: 'k1',
        accountId: 'u1',
        keyPrefix: 'mmo_live_1234',
        isActive: true,
        scopes: [PartnerScope.ORDERS_WRITE],
      });
      accountRepo.findOne.mockResolvedValueOnce({
        id: 'u1',
        status: AccountStatus.ACTIVE,
        role: { code: 'USER' },
      });
      accessRepo.findOne.mockResolvedValueOnce({
        enabled: true,
        allowedScopes: [PartnerScope.ORDERS_WRITE],
        ipWhitelist: ['192.168.1.0/24'],
        rateLimitPerMinute: 60,
      });
      await expect(
        guard.canActivate(
          makeCtx({ 'x-api-key': 'mmo_live_abc' }, '10.0.0.5').ctx,
        ),
      ).rejects.toThrow(ForbiddenException);

      // Valid request
      keyRepo.findOne.mockResolvedValueOnce({
        id: 'k1',
        accountId: 'u1',
        keyPrefix: 'mmo_live_1234',
        isActive: true,
        scopes: [PartnerScope.ORDERS_WRITE],
        lastUsedAt: null,
      });
      accountRepo.findOne.mockResolvedValueOnce({
        id: 'u1',
        status: AccountStatus.ACTIVE,
        role: { code: 'USER' },
      });
      accessRepo.findOne.mockResolvedValueOnce({
        enabled: true,
        allowedScopes: [PartnerScope.ORDERS_WRITE],
        ipWhitelist: ['10.0.0.0/24'],
        rateLimitPerMinute: 60,
      });

      const valid = makeCtx({ 'x-api-key': 'mmo_live_abc' }, '10.0.0.5');
      await expect(guard.canActivate(valid.ctx)).resolves.toBe(true);
      expect(valid.req.partnerAuth).toEqual({
        accountId: 'u1',
        apiKeyId: 'k1',
        keyPrefix: 'mmo_live_1234',
        effectiveScopes: [PartnerScope.ORDERS_WRITE],
        rateLimitPerMinute: 60,
      });
      expect(keyRepo.update).toHaveBeenCalled();
    });

    it('should log handler requests safely and skip /v1/partner/docs', (done) => {
      const logRepo = {
        create: jest.fn((d: unknown) => d),
        save: jest.fn().mockResolvedValue(undefined),
      };
      const interceptor = new PartnerRequestLogInterceptor(logRepo as never);

      const docsCtx = {
        switchToHttp: () => ({
          getRequest: () => ({
            originalUrl: '/api/v1/partner/docs',
            headers: {},
          }),
          getResponse: () => ({ statusCode: 200 }),
        }),
      } as unknown as ExecutionContext;

      interceptor
        .intercept(docsCtx, { handle: () => of({ ok: true }) })
        .subscribe({
          complete: () => {
            expect(logRepo.save).not.toHaveBeenCalled();

            const errCtx = {
              switchToHttp: () => ({
                getRequest: () => ({
                  originalUrl: '/api/v1/partner/orders',
                  method: 'POST',
                  ip: '::ffff:127.0.0.1',
                  headers: {
                    'x-api-key': 'mmo_live_secret',
                    'user-agent': 'PartnerBot/1.0',
                  },
                  partnerAuth: {
                    accountId: 'u1',
                    apiKeyId: 'k1',
                    keyPrefix: 'mmo_live_1234',
                  },
                }),
                getResponse: () => ({ statusCode: 200 }),
              }),
            } as unknown as ExecutionContext;

            interceptor
              .intercept(errCtx, {
                handle: () =>
                  throwError(
                    () =>
                      new HttpException(
                        { errorCode: 'DUPLICATE_PARTNER_REFERENCE' },
                        HttpStatus.CONFLICT,
                      ),
                  ),
              })
              .subscribe({
                error: () => {
                  expect(logRepo.save).toHaveBeenCalledWith(
                    expect.objectContaining({
                      accountId: 'u1',
                      apiKeyId: 'k1',
                      keyPrefix: 'mmo_live_1234',
                      statusCode: 409,
                      errorCode: 'DUPLICATE_PARTNER_REFERENCE',
                      ipAddress: '127.0.0.1',
                    }),
                  );
                  done();
                },
              });
          },
        });
    });
  });

  describe('PartnerCommerceService', () => {
    const createCommerceService = () => {
      const manager = {
        findOne: jest.fn(),
        create: jest.fn((_e: unknown, data: Record<string, unknown>) => ({
          id: 'created-id',
          placedAt: new Date(),
          ...data,
        })),
        save: jest.fn((_e: unknown, data: Record<string, unknown>) =>
          Promise.resolve({ id: 'created-id', ...data }),
        ),
      };
      const inventoryItemRepository = {
        createQueryBuilder: jest.fn(),
        find: jest.fn(),
      };
      const orderRepository = {
        createQueryBuilder: jest.fn(),
        findOne: jest.fn(),
      };
      const orderItemRepository = { find: jest.fn() };
      const dataSource = {
        transaction: jest.fn((cb: (m: typeof manager) => unknown) =>
          cb(manager),
        ),
      };
      const inventoryService = {
        lockSellableItems: jest.fn(),
        assignToOrderItem: jest.fn().mockResolvedValue({}),
        decryptDeliveryPayload: jest.fn(() => ({
          username: 'nick1',
          password: 'pw',
        })),
      };
      const financeService = {
        debit: jest.fn().mockResolvedValue({ id: 'wt-1' }),
      };
      const idempotencyService = {
        hash: jest.fn(() => 'req-hash'),
        begin: jest.fn().mockResolvedValue({
          state: 'NEW',
          record: { id: 'idem-1' },
        }),
        complete: jest.fn().mockResolvedValue(undefined),
      };

      const service = new PartnerCommerceService(
        inventoryItemRepository as never,
        orderRepository as never,
        orderItemRepository as never,
        dataSource as never,
        inventoryService as never,
        financeService as never,
        idempotencyService as never,
      );

      return {
        service,
        manager,
        inventoryItemRepository,
        orderRepository,
        inventoryService,
        financeService,
        idempotencyService,
      };
    };

    const partnerAuth = {
      accountId: 'user-1',
      apiKeyId: 'key-1',
      keyPrefix: 'mmo_live_1234',
      effectiveScopes: [
        PartnerScope.PRODUCTS_READ,
        PartnerScope.INVENTORY_READ,
        PartnerScope.ORDERS_READ,
        PartnerScope.ORDERS_WRITE,
      ],
      rateLimitPerMinute: 60,
    };

    const mockAuthChain = (manager: { findOne: jest.Mock }) => {
      manager.findOne
        .mockResolvedValueOnce({ id: 'user-1', status: AccountStatus.ACTIVE })
        .mockResolvedValueOnce({
          accountId: 'user-1',
          enabled: true,
          allowedScopes: [PartnerScope.ORDERS_WRITE],
        })
        .mockResolvedValueOnce({
          id: 'key-1',
          accountId: 'user-1',
          isActive: true,
          scopes: [PartnerScope.ORDERS_WRITE],
        });
    };

    it('should buy the exact account at its own price, debit wallet, and store safe idempotency response', async () => {
      const {
        service,
        manager,
        inventoryService,
        financeService,
        idempotencyService,
      } = createCommerceService();

      mockAuthChain(manager);
      manager.findOne.mockResolvedValueOnce(null); // partnerReference duplicate check
      const item = {
        id: 'inv-1',
        productId: 'prod-1',
        price: '45000.0000',
        encryptedPayload: 'secret',
        costPrice: '1000.0000',
        product: {
          id: 'prod-1',
          name: 'Kho TikTok US',
          slug: 'kho-tiktok-us',
          status: ProductStatus.ACTIVE,
          warrantyDurationDays: 7,
        },
      };
      inventoryService.lockSellableItems.mockResolvedValueOnce([item]);

      const res = (await service.createOrder(
        partnerAuth,
        { inventoryItemId: 'inv-1', partnerReference: 'EXT-REF-001' },
        'idem-key-123456',
      )) as { order: Record<string, unknown> & { items: unknown[] } };

      expect(idempotencyService.hash).toHaveBeenCalledWith({
        inventoryItemId: 'inv-1',
        partnerReference: 'EXT-REF-001',
      });
      expect(inventoryService.lockSellableItems).toHaveBeenCalledWith(manager, [
        'inv-1',
      ]);
      expect(inventoryService.assignToOrderItem).toHaveBeenCalledWith(
        manager,
        item,
        'created-id',
        InventoryItemStatus.SOLD,
      );
      expect(res.order.status).toBe(OrderStatus.COMPLETED);
      expect(res.order.paymentStatus).toBe(PaymentStatus.PAID);
      expect(res.order.paymentMethod).toBe(PaymentMethod.WALLET);
      expect(res.order.totalAmount).toBe('45000.0000');
      expect(res.order.partnerReference).toBe('EXT-REF-001');
      expect(res.order.items[0]).toMatchObject({
        productId: 'prod-1',
        variantName: null,
        sku: null,
        quantity: 1,
        unitPrice: '45000.0000',
      });
      const serialized = JSON.stringify(res);
      expect(serialized).not.toContain('costPrice');
      expect(serialized).not.toContain('encryptedPayload');
      expect(serialized).not.toContain('secret');
      expect(financeService.debit).toHaveBeenCalledWith(
        manager,
        expect.objectContaining({
          accountId: 'user-1',
          amount: '45000.0000',
          purpose: 'PARTNER_ORDER_PAYMENT',
        }),
      );
      expect(idempotencyService.complete).toHaveBeenCalledWith(
        manager,
        { id: 'idem-1' },
        res,
      );
    });

    it('should reject missing Idempotency-Key and propagate INVENTORY_NOT_AVAILABLE without debiting', async () => {
      const { service, manager, inventoryService, financeService } =
        createCommerceService();

      await expect(
        service.createOrder(partnerAuth, { inventoryItemId: 'inv-1' }, 'short'),
      ).rejects.toThrow(BadRequestException);

      mockAuthChain(manager);
      inventoryService.lockSellableItems.mockRejectedValueOnce(
        new BadRequestException({ errorCode: 'INVENTORY_NOT_AVAILABLE' }),
      );

      await expect(
        service.createOrder(
          partnerAuth,
          { inventoryItemId: 'inv-buff' },
          'idem-key-123456',
        ),
      ).rejects.toThrow(BadRequestException);
      expect(financeService.debit).not.toHaveBeenCalled();
      expect(inventoryService.assignToOrderItem).not.toHaveBeenCalled();
    });

    it('should reject the legacy body (productVariantId, quantity) via ValidationPipe whitelist', async () => {
      const pipe = new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      });
      const metadata = {
        type: 'body' as const,
        metatype: CreatePartnerOrderDto,
      };
      const uuid = '6f1c7d4e-8a3b-4c5d-9e2f-1a2b3c4d5e6f';

      await expect(
        pipe.transform({ productVariantId: uuid, quantity: 1 }, metadata),
      ).rejects.toThrow(BadRequestException);
      await expect(
        pipe.transform({ inventoryItemId: uuid }, metadata),
      ).resolves.toMatchObject({ inventoryItemId: uuid });
    });

    it('should decrypt order delivery for COMPLETED PAID orders and block REFUNDED orders', async () => {
      const { service, orderRepository, inventoryItemRepository } =
        createCommerceService();

      orderRepository.findOne.mockResolvedValueOnce({
        id: 'ord-1',
        orderNumber: 'ORD123',
        status: OrderStatus.COMPLETED,
        paymentStatus: PaymentStatus.PAID,
        deliveredAt: new Date(),
        items: [
          {
            id: 'oi-1',
            productId: 'prod-1',
            productName: 'Nick',
            variantName: null,
            sku: null,
            quantity: 1,
          },
        ],
      });
      inventoryItemRepository.find.mockResolvedValueOnce([
        {
          id: 'inv-1',
          orderItemId: 'oi-1',
          encryptedPayload: 'v1:encrypted',
          status: InventoryItemStatus.SOLD,
        },
      ]);

      const delivery = await service.getOrderDelivery('user-1', 'ord-1');
      expect(delivery.items[0].deliveries).toEqual([
        { username: 'nick1', password: 'pw' },
      ]);

      orderRepository.findOne.mockResolvedValueOnce({
        id: 'ord-2',
        status: OrderStatus.REFUNDED,
        paymentStatus: PaymentStatus.REFUNDED,
        items: [],
      });
      await expect(service.getOrderDelivery('user-1', 'ord-2')).rejects.toThrow(
        ConflictException,
      );

      orderRepository.findOne.mockResolvedValueOnce(null);
      await expect(
        service.getOrderDelivery('user-1', 'ord-missing'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
