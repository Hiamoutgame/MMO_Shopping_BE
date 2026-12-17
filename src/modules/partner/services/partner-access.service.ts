import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { getEffectiveRoleCode } from '../../../common/auth/account-role';
import {
  addMoney,
  formatMoney,
  subtractMoney,
} from '../../../common/utils/money';
import { Order } from '../../commerce/entities/order.entity';
import { OrderStatus } from '../../commerce/enums/order-status.enum';
import { Account } from '../../identity/entities/account.entity';
import { AuditService } from '../../system/services/audit.service';
import {
  QueryAdminPartnerReportDto,
  QueryAdminPartnersDto,
  UpdatePartnerAccessDto,
} from '../dto/partner-access.dto';
import {
  QueryAdminPartnerKeysDto,
  QueryAdminPartnerLogsDto,
  RevokePartnerApiKeyDto,
} from '../dto/partner-api-key.dto';
import { PartnerAccess } from '../entities/partner-access.entity';
import { PartnerApiKey } from '../entities/partner-api-key.entity';
import { PartnerRequestLog } from '../entities/partner-request-log.entity';
import { PartnerScope } from '../enums/partner-scope.enum';
import { isValidWhitelistEntry } from '../utils/ip-match.util';

@Injectable()
export class PartnerAccessService {
  constructor(
    @InjectRepository(PartnerAccess)
    private readonly partnerAccessRepository: Repository<PartnerAccess>,
    @InjectRepository(PartnerApiKey)
    private readonly partnerApiKeyRepository: Repository<PartnerApiKey>,
    @InjectRepository(PartnerRequestLog)
    private readonly partnerRequestLogRepository: Repository<PartnerRequestLog>,
    @InjectRepository(Order)
    private readonly orderRepository: Repository<Order>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  async listPartners(query: QueryAdminPartnersDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;

    const qb = this.partnerAccessRepository
      .createQueryBuilder('access')
      .leftJoinAndSelect('access.account', 'account')
      .orderBy('access.updatedAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (query.enabled !== undefined) {
      qb.andWhere('access.enabled = :enabled', { enabled: query.enabled });
    }
    if (query.search?.trim()) {
      qb.andWhere(
        '(account.email ILIKE :search OR account.name ILIKE :search)',
        { search: `%${query.search.trim()}%` },
      );
    }

    const [items, total] = await qb.getManyAndCount();
    const activeCountMap = await this.getActiveKeyCountMap(
      items.map((item) => item.accountId),
    );

    return {
      items: items.map((item) =>
        this.serializeAdminAccess(
          item,
          item.account,
          activeCountMap.get(item.accountId) ?? 0,
        ),
      ),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async updateAccess(
    accountId: string,
    dto: UpdatePartnerAccessDto,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    const validatedIpWhitelist =
      dto.ipWhitelist !== undefined
        ? this.validateIpWhitelist(dto.ipWhitelist)
        : undefined;
    const normalizedScopes =
      dto.allowedScopes !== undefined
        ? Array.from(new Set<PartnerScope>(dto.allowedScopes))
        : undefined;

    return this.dataSource.transaction(async (manager) => {
      const account = await manager.findOne(Account, {
        where: { id: accountId },
        relations: { role: true },
      });
      if (!account) {
        throw new NotFoundException({
          success: false,
          data: null,
          message: 'Account not found.',
          errorCode: 'ACCOUNT_NOT_FOUND',
        });
      }

      if (getEffectiveRoleCode(account.role?.code) !== 'USER') {
        throw new BadRequestException({
          success: false,
          data: null,
          message: 'Only USER accounts can be granted partner API access.',
          errorCode: 'NON_USER_PARTNER_NOT_ALLOWED',
        });
      }

      let access = await manager.findOne(PartnerAccess, {
        where: { accountId },
        lock: { mode: 'pessimistic_write' },
      });

      const before = access ? this.serializeAdminAccess(access) : null;
      const now = new Date();

      if (!access) {
        access = manager.create(PartnerAccess, {
          accountId,
          enabled: dto.enabled,
          allowedScopes: normalizedScopes ?? [],
          ipWhitelist: validatedIpWhitelist ?? [],
          rateLimitPerMinute: dto.rateLimitPerMinute ?? 60,
          maxActiveKeys: dto.maxActiveKeys ?? 3,
          note: dto.note ?? null,
          grantedByAccountId: dto.enabled ? adminAccountId : null,
          grantedAt: dto.enabled ? now : null,
          revokedAt: dto.enabled ? null : now,
        });
      } else {
        const wasEnabled = access.enabled;
        access.enabled = dto.enabled;
        if (normalizedScopes !== undefined) {
          access.allowedScopes = normalizedScopes;
        }
        if (validatedIpWhitelist !== undefined) {
          access.ipWhitelist = validatedIpWhitelist;
        }
        if (dto.rateLimitPerMinute !== undefined) {
          access.rateLimitPerMinute = dto.rateLimitPerMinute;
        }
        if (dto.maxActiveKeys !== undefined) {
          access.maxActiveKeys = dto.maxActiveKeys;
        }
        if (dto.note !== undefined) {
          access.note = dto.note;
        }
        if (dto.enabled) {
          if (!wasEnabled || !access.grantedAt) {
            access.grantedAt = now;
            access.grantedByAccountId = adminAccountId;
          }
          access.revokedAt = null;
        } else {
          access.revokedAt = now;
        }
      }

      const saved = await manager.save(PartnerAccess, access);
      const after = this.serializeAdminAccess(saved, account);

      await this.auditService.log({
        adminAccountId,
        action: dto.enabled
          ? 'PARTNER_ACCESS_UPDATED'
          : 'PARTNER_ACCESS_DISABLED',
        targetType: 'PartnerAccess',
        targetId: saved.id,
        metadata: {
          accountId,
          before,
          after,
        },
        ipAddress,
        manager,
      });

      return { access: after };
    });
  }

  async listKeys(query: QueryAdminPartnerKeysDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;

    const qb = this.partnerApiKeyRepository
      .createQueryBuilder('apiKey')
      .leftJoinAndSelect('apiKey.account', 'account')
      .orderBy('apiKey.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (query.accountId) {
      qb.andWhere('apiKey.accountId = :accountId', {
        accountId: query.accountId,
      });
    }
    if (query.isActive !== undefined) {
      qb.andWhere('apiKey.isActive = :isActive', { isActive: query.isActive });
    }

    const [items, total] = await qb.getManyAndCount();
    return {
      items: items.map((item) => this.serializeAdminKey(item, item.account)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async revokeKey(
    id: string,
    dto: RevokePartnerApiKeyDto,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    return this.dataSource.transaction(async (manager) => {
      const key = await manager.findOne(PartnerApiKey, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!key) {
        throw new NotFoundException({
          success: false,
          data: null,
          message: 'Partner API key not found.',
          errorCode: 'KEY_NOT_FOUND',
        });
      }

      const reason = dto.reason?.trim() || 'Revoked by admin';
      if (key.isActive) {
        key.isActive = false;
        key.revokedAt = new Date();
        key.revokedByAccountId = adminAccountId;
        key.revokeReason = reason;
        await manager.save(PartnerApiKey, key);
      }

      await this.auditService.log({
        adminAccountId,
        action: 'PARTNER_API_KEY_REVOKED',
        targetType: 'PartnerApiKey',
        targetId: key.id,
        metadata: {
          accountId: key.accountId,
          keyPrefix: key.keyPrefix,
          reason: key.revokeReason,
        },
        ipAddress,
        manager,
      });

      return { key: this.serializeAdminKey(key) };
    });
  }

  async listLogs(query: QueryAdminPartnerLogsDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;

    const qb = this.partnerRequestLogRepository
      .createQueryBuilder('log')
      .leftJoinAndSelect('log.account', 'account')
      .orderBy('log.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (query.accountId) {
      qb.andWhere('log.accountId = :accountId', { accountId: query.accountId });
    }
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
      items: items.map((item) => this.serializeLog(item)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async getReport(query: QueryAdminPartnerReportDto) {
    const qb = this.orderRepository
      .createQueryBuilder('ord')
      .leftJoinAndSelect('ord.account', 'account')
      .where('ord.partnerApiKeyId IS NOT NULL')
      .andWhere('ord.status != :cancelled', {
        cancelled: OrderStatus.CANCELLED,
      })
      .orderBy('ord.placedAt', 'DESC');

    if (query.accountId) {
      qb.andWhere('ord.accountId = :accountId', { accountId: query.accountId });
    }
    if (query.from) {
      qb.andWhere('ord.placedAt >= :from', { from: new Date(query.from) });
    }
    if (query.to) {
      qb.andWhere('ord.placedAt <= :to', { to: new Date(query.to) });
    }

    const orders = await qb.getMany();
    let grossAmount = '0.0000';
    let refundedAmount = '0.0000';

    const byPartnerMap = new Map<
      string,
      {
        accountId: string;
        email: string | null;
        name: string | null;
        totalOrders: number;
        grossAmount: string;
        refundedAmount: string;
        netAmount: string;
      }
    >();

    for (const order of orders) {
      grossAmount = addMoney(grossAmount, order.totalAmount);
      refundedAmount = addMoney(refundedAmount, order.refundedAmount || '0');

      const existing = byPartnerMap.get(order.accountId) ?? {
        accountId: order.accountId,
        email: order.account?.email ?? null,
        name: order.account?.name ?? null,
        totalOrders: 0,
        grossAmount: '0.0000',
        refundedAmount: '0.0000',
        netAmount: '0.0000',
      };
      existing.totalOrders += 1;
      existing.grossAmount = addMoney(existing.grossAmount, order.totalAmount);
      existing.refundedAmount = addMoney(
        existing.refundedAmount,
        order.refundedAmount || '0',
      );
      existing.netAmount = subtractMoney(
        existing.grossAmount,
        existing.refundedAmount,
      );
      byPartnerMap.set(order.accountId, existing);
    }

    const netAmount = subtractMoney(grossAmount, refundedAmount);

    return {
      totalOrders: orders.length,
      grossAmount: formatMoney(grossAmount),
      refundedAmount: formatMoney(refundedAmount),
      netAmount: formatMoney(netAmount),
      currency: 'VND',
      byPartner: Array.from(byPartnerMap.values()),
    };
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

  private async getActiveKeyCountMap(
    accountIds: string[],
  ): Promise<Map<string, number>> {
    const map = new Map<string, number>();
    if (accountIds.length === 0) {
      return map;
    }

    const rows = await this.partnerApiKeyRepository
      .createQueryBuilder('key')
      .select('key.accountId', 'accountId')
      .addSelect('COUNT(key.id)', 'cnt')
      .where('key.accountId IN (:...accountIds)', { accountIds })
      .andWhere('key.isActive = :isActive', { isActive: true })
      .andWhere('key.revokedAt IS NULL')
      .andWhere('(key.expiresAt IS NULL OR key.expiresAt > :now)', {
        now: new Date(),
      })
      .groupBy('key.accountId')
      .getRawMany<{ accountId: string; cnt: string }>();

    for (const row of rows) {
      map.set(row.accountId, Number(row.cnt) || 0);
    }
    return map;
  }

  private serializeAdminAccess(
    access: PartnerAccess,
    account?: Account | null,
    activeKeyCount?: number,
  ) {
    return {
      id: access.id,
      accountId: access.accountId,
      account: account
        ? {
            id: account.id,
            email: account.email,
            name: account.name,
            status: account.status,
          }
        : undefined,
      enabled: access.enabled,
      allowedScopes: access.allowedScopes ?? [],
      ipWhitelist: access.ipWhitelist ?? [],
      rateLimitPerMinute: access.rateLimitPerMinute,
      maxActiveKeys: access.maxActiveKeys,
      activeKeyCount: activeKeyCount ?? undefined,
      note: access.note ?? null,
      grantedByAccountId: access.grantedByAccountId ?? null,
      grantedAt: access.grantedAt ?? null,
      revokedAt: access.revokedAt ?? null,
      createdAt: access.createdAt,
      updatedAt: access.updatedAt,
    };
  }

  private serializeAdminKey(key: PartnerApiKey, account?: Account | null) {
    const now = new Date();
    let status: 'ACTIVE' | 'REVOKED' | 'EXPIRED' = 'ACTIVE';
    if (!key.isActive || key.revokedAt) {
      status = 'REVOKED';
    } else if (key.expiresAt && key.expiresAt <= now) {
      status = 'EXPIRED';
    }

    return {
      id: key.id,
      accountId: key.accountId,
      account: account
        ? {
            id: account.id,
            email: account.email,
            name: account.name,
            status: account.status,
          }
        : undefined,
      name: key.name,
      keyPrefix: key.keyPrefix,
      scopes: key.scopes ?? [],
      isActive: key.isActive,
      status,
      lastUsedAt: key.lastUsedAt ?? null,
      expiresAt: key.expiresAt ?? null,
      revokedAt: key.revokedAt ?? null,
      revokedByAccountId: key.revokedByAccountId ?? null,
      revokeReason: key.revokeReason ?? null,
      rotatedFromKeyId: key.rotatedFromKeyId ?? null,
      createdAt: key.createdAt,
      updatedAt: key.updatedAt,
    };
  }

  private serializeLog(log: PartnerRequestLog) {
    return {
      id: log.id,
      accountId: log.accountId ?? null,
      account: log.account
        ? {
            id: log.account.id,
            email: log.account.email,
            name: log.account.name,
          }
        : null,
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
    };
  }
}
