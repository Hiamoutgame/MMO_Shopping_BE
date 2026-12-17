import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { OrderItem } from '../../commerce/entities/order-item.entity';
import { Order } from '../../commerce/entities/order.entity';
import { UpdateIpWhitelistDto } from '../dto/partner-access.dto';
import {
  CreatePartnerApiKeyDto,
  QueryPartnerLogsDto,
} from '../dto/partner-api-key.dto';
import { QueryPartnerOrdersDto } from '../dto/partner-commerce.dto';
import { PartnerAccess } from '../entities/partner-access.entity';
import { PartnerApiKey } from '../entities/partner-api-key.entity';
import { PartnerRequestLog } from '../entities/partner-request-log.entity';
import { PartnerScope } from '../enums/partner-scope.enum';
import { isValidWhitelistEntry } from '../utils/ip-match.util';

@Injectable()
export class PartnerApiKeyService {
  constructor(
    @InjectRepository(PartnerAccess)
    private readonly partnerAccessRepository: Repository<PartnerAccess>,
    @InjectRepository(PartnerApiKey)
    private readonly partnerApiKeyRepository: Repository<PartnerApiKey>,
    @InjectRepository(PartnerRequestLog)
    private readonly partnerRequestLogRepository: Repository<PartnerRequestLog>,
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepository: Repository<OrderItem>,
    private readonly dataSource: DataSource,
  ) {}

  hashApiKey(rawKey: string): string {
    return createHash('sha256').update(rawKey).digest('hex');
  }

  async getMyAccess(accountId: string) {
    const access = await this.partnerAccessRepository.findOne({
      where: { accountId },
    });
    const activeKeyCount = await this.countActiveKeys(accountId);
    if (!access) {
      return {
        access: {
          enabled: false,
          allowedScopes: [],
          ipWhitelist: [],
          rateLimitPerMinute: 60,
          maxActiveKeys: 3,
          activeKeyCount,
          grantedAt: null,
          revokedAt: null,
        },
      };
    }

    return {
      access: this.serializeUserAccess(access, activeKeyCount),
    };
  }

  async updateMyIpWhitelist(accountId: string, dto: UpdateIpWhitelistDto) {
    const cleanedWhitelist = this.validateIpWhitelist(dto.ipWhitelist);

    return this.dataSource.transaction(async (manager) => {
      const access = await manager.findOne(PartnerAccess, {
        where: { accountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!access || !access.enabled) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: 'Partner API access is disabled for this account.',
          errorCode: 'PARTNER_ACCESS_DISABLED',
        });
      }

      access.ipWhitelist = cleanedWhitelist;
      const saved = await manager.save(PartnerAccess, access);
      const activeKeyCount = await this.countActiveKeys(accountId, manager);
      return { access: this.serializeUserAccess(saved, activeKeyCount) };
    });
  }

  async listMyKeys(accountId: string) {
    const [access, keys] = await Promise.all([
      this.partnerAccessRepository.findOne({ where: { accountId } }),
      this.partnerApiKeyRepository.find({
        where: { accountId },
        order: { createdAt: 'DESC' },
      }),
    ]);

    return {
      items: keys.map((key) => this.serializeUserKey(key, access)),
    };
  }

  async createMyKey(accountId: string, dto: CreatePartnerApiKeyDto) {
    let expiresAt: Date | null = null;
    if (dto.expiresAt) {
      expiresAt = new Date(dto.expiresAt);
      if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) {
        throw new BadRequestException({
          success: false,
          data: null,
          message: 'expiresAt must be a valid future timestamp.',
          errorCode: 'INVALID_EXPIRY',
        });
      }
    }

    return this.dataSource.transaction(async (manager) => {
      const access = await manager.findOne(PartnerAccess, {
        where: { accountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!access || !access.enabled) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: 'Partner API access is disabled for this account.',
          errorCode: 'PARTNER_ACCESS_DISABLED',
        });
      }

      const requestedScopes =
        dto.scopes !== undefined
          ? Array.from(new Set<PartnerScope>(dto.scopes))
          : [...(access.allowedScopes ?? [])];

      if (requestedScopes.length === 0) {
        throw new BadRequestException({
          success: false,
          data: null,
          message: 'At least one partner scope is required.',
          errorCode: 'INVALID_SCOPES',
        });
      }

      const disallowed = requestedScopes.filter(
        (scope) => !(access.allowedScopes ?? []).includes(scope),
      );
      if (disallowed.length > 0) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: `Scope(s) not allowed for this partner: ${disallowed.join(', ')}`,
          errorCode: 'SCOPE_NOT_ALLOWED',
        });
      }

      const activeCount = await this.countActiveKeys(accountId, manager);
      if (activeCount >= access.maxActiveKeys) {
        throw new ConflictException({
          success: false,
          data: null,
          message: `Maximum active API keys (${access.maxActiveKeys}) reached.`,
          errorCode: 'MAX_ACTIVE_KEYS_REACHED',
        });
      }

      const generated = this.generatePlainKey();
      const created = await manager.save(
        PartnerApiKey,
        manager.create(PartnerApiKey, {
          accountId,
          name: dto.name.trim(),
          keyPrefix: generated.keyPrefix,
          keyHash: generated.keyHash,
          scopes: requestedScopes,
          isActive: true,
          expiresAt,
        }),
      );

      return {
        key: this.serializeUserKey(created, access),
        apiKey: generated.plainKey,
      };
    });
  }

  async rotateMyKey(accountId: string, keyId: string) {
    return this.dataSource.transaction(async (manager) => {
      const access = await manager.findOne(PartnerAccess, {
        where: { accountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!access || !access.enabled) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: 'Partner API access is disabled for this account.',
          errorCode: 'PARTNER_ACCESS_DISABLED',
        });
      }

      const oldKey = await manager.findOne(PartnerApiKey, {
        where: { id: keyId, accountId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!oldKey) {
        throw new NotFoundException({
          success: false,
          data: null,
          message: 'Partner API key not found.',
          errorCode: 'KEY_NOT_FOUND',
        });
      }

      const now = new Date();
      if (
        !oldKey.isActive ||
        oldKey.revokedAt ||
        (oldKey.expiresAt && oldKey.expiresAt <= now)
      ) {
        throw new ConflictException({
          success: false,
          data: null,
          message: 'Revoked or expired keys cannot be rotated.',
          errorCode: 'KEY_NOT_ROTATABLE',
        });
      }

      const nextScopes = (oldKey.scopes ?? []).filter((scope) =>
        (access.allowedScopes ?? []).includes(scope),
      );
      if (nextScopes.length === 0) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: 'No allowed scopes remain on this key to rotate.',
          errorCode: 'SCOPE_NOT_ALLOWED',
        });
      }

      oldKey.isActive = false;
      oldKey.revokedAt = now;
      oldKey.revokeReason = 'Rotated by user';
      await manager.save(PartnerApiKey, oldKey);

      const generated = this.generatePlainKey();
      const newKey = await manager.save(
        PartnerApiKey,
        manager.create(PartnerApiKey, {
          accountId,
          name: oldKey.name,
          keyPrefix: generated.keyPrefix,
          keyHash: generated.keyHash,
          scopes: nextScopes,
          isActive: true,
          expiresAt: oldKey.expiresAt ?? null,
          rotatedFromKeyId: oldKey.id,
        }),
      );

      return {
        key: this.serializeUserKey(newKey, access),
        revokedKeyId: oldKey.id,
        apiKey: generated.plainKey,
      };
    });
  }

  async revokeMyKey(accountId: string, keyId: string) {
    const key = await this.partnerApiKeyRepository.findOne({
      where: { id: keyId, accountId },
    });
    if (!key) {
      throw new NotFoundException({
        success: false,
        data: null,
        message: 'Partner API key not found.',
        errorCode: 'KEY_NOT_FOUND',
      });
    }

    if (key.isActive) {
      key.isActive = false;
      key.revokedAt = new Date();
      key.revokeReason = 'Revoked by user';
      await this.partnerApiKeyRepository.save(key);
    }

    return {
      revoked: true,
      keyId: key.id,
    };
  }

  async listMyOrders(accountId: string, query: QueryPartnerOrdersDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;

    const qb = this.orderRepository
      .createQueryBuilder('ord')
      .where('ord.accountId = :accountId', { accountId })
      .andWhere('ord.partnerApiKeyId IS NOT NULL')
      .orderBy('ord.placedAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (query.status) {
      qb.andWhere('ord.status = :status', { status: query.status });
    }
    if (query.partnerReference?.trim()) {
      qb.andWhere('ord.partnerReference = :partnerReference', {
        partnerReference: query.partnerReference.trim(),
      });
    }

    const [orders, total] = await qb.getManyAndCount();
    const orderIds = orders.map((order) => order.id);
    const items =
      orderIds.length > 0
        ? await this.orderItemRepository.find({
            where: { orderId: In(orderIds) },
          })
        : [];
    const itemMap = new Map<string, OrderItem[]>();
    for (const item of items) {
      const list = itemMap.get(item.orderId) ?? [];
      list.push(item);
      itemMap.set(item.orderId, list);
    }

    return {
      items: orders.map((order) => ({
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentMethod: order.paymentMethod ?? null,
        subtotal: order.subtotal,
        discountAmount: order.discountAmount,
        totalAmount: order.totalAmount,
        refundedAmount: order.refundedAmount,
        currency: order.currency,
        partnerApiKeyId: order.partnerApiKeyId ?? null,
        partnerReference: order.partnerReference ?? null,
        placedAt: order.placedAt,
        paidAt: order.paidAt ?? null,
        deliveredAt: order.deliveredAt ?? null,
        items: (itemMap.get(order.id) ?? []).map((item) => ({
          id: item.id,
          productId: item.productId,
          productName: item.productName,
          variantName: item.variantName ?? null,
          sku: item.sku ?? null,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          totalAmount: item.totalAmount,
          warrantyExpiresAt: item.warrantyExpiresAt ?? null,
        })),
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async listMyLogs(accountId: string, query: QueryPartnerLogsDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;

    const qb = this.partnerRequestLogRepository
      .createQueryBuilder('log')
      .where('log.accountId = :accountId', { accountId })
      .orderBy('log.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (query.apiKeyId) {
      qb.andWhere('log.apiKeyId = :apiKeyId', { apiKeyId: query.apiKeyId });
    }
    if (query.statusCode !== undefined) {
      qb.andWhere('log.statusCode = :statusCode', {
        statusCode: query.statusCode,
      });
    }
    if (query.from) {
      qb.andWhere('log.createdAt >= :from', { from: new Date(query.from) });
    }
    if (query.to) {
      qb.andWhere('log.createdAt <= :to', { to: new Date(query.to) });
    }

    const [items, total] = await qb.getManyAndCount();
    return {
      items: items.map((log) => ({
        id: log.id,
        apiKeyId: log.apiKeyId ?? null,
        keyPrefix: log.keyPrefix ?? null,
        method: log.method,
        path: log.path,
        statusCode: log.statusCode,
        errorCode: log.errorCode ?? null,
        ipAddress: log.ipAddress ?? null,
        userAgent: log.userAgent ?? null,
        durationMs: log.durationMs,
        createdAt: log.createdAt,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  private generatePlainKey() {
    const plainKey = `mmo_live_${randomBytes(32).toString('base64url')}`;
    const keyPrefix = plainKey.slice(0, 16);
    const keyHash = this.hashApiKey(plainKey);
    return { plainKey, keyPrefix, keyHash };
  }

  private async countActiveKeys(
    accountId: string,
    manager?: EntityManager,
  ): Promise<number> {
    const repo = manager
      ? manager.getRepository(PartnerApiKey)
      : this.partnerApiKeyRepository;
    return repo
      .createQueryBuilder('key')
      .where('key.accountId = :accountId', { accountId })
      .andWhere('key.isActive = :isActive', { isActive: true })
      .andWhere('key.revokedAt IS NULL')
      .andWhere('(key.expiresAt IS NULL OR key.expiresAt > :now)', {
        now: new Date(),
      })
      .getCount();
  }

  private validateIpWhitelist(ipWhitelist: string[]): string[] {
    const cleaned: string[] = [];
    for (const raw of ipWhitelist) {
      const trimmed = raw.trim();
      if (!isValidWhitelistEntry(trimmed)) {
        throw new BadRequestException({
          success: false,
          data: null,
          message: `Invalid IP or CIDR entry in whitelist: ${raw}`,
          errorCode: 'INVALID_IP_WHITELIST',
        });
      }
      if (!cleaned.includes(trimmed)) {
        cleaned.push(trimmed);
      }
    }
    return cleaned;
  }

  private serializeUserAccess(access: PartnerAccess, activeKeyCount: number) {
    return {
      enabled: access.enabled,
      allowedScopes: access.allowedScopes ?? [],
      ipWhitelist: access.ipWhitelist ?? [],
      rateLimitPerMinute: access.rateLimitPerMinute,
      maxActiveKeys: access.maxActiveKeys,
      activeKeyCount,
      grantedAt: access.grantedAt ?? null,
      revokedAt: access.revokedAt ?? null,
    };
  }

  private serializeUserKey(key: PartnerApiKey, access?: PartnerAccess | null) {
    const now = new Date();
    let status: 'ACTIVE' | 'REVOKED' | 'EXPIRED' = 'ACTIVE';
    if (!key.isActive || key.revokedAt) {
      status = 'REVOKED';
    } else if (key.expiresAt && key.expiresAt <= now) {
      status = 'EXPIRED';
    }

    const allowedScopes = access?.enabled ? (access.allowedScopes ?? []) : [];
    const effectiveScopes = (key.scopes ?? []).filter((scope) =>
      allowedScopes.includes(scope),
    );

    return {
      id: key.id,
      name: key.name,
      keyPrefix: key.keyPrefix,
      scopes: key.scopes ?? [],
      effectiveScopes,
      isActive: key.isActive,
      status,
      lastUsedAt: key.lastUsedAt ?? null,
      expiresAt: key.expiresAt ?? null,
      revokedAt: key.revokedAt ?? null,
      revokeReason: key.revokeReason ?? null,
      rotatedFromKeyId: key.rotatedFromKeyId ?? null,
      createdAt: key.createdAt,
      updatedAt: key.updatedAt,
    };
  }
}
