import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import type { Response } from 'express';
import { Repository } from 'typeorm';
import { getEffectiveRoleCode } from '../../../common/auth/account-role';
import { Account } from '../../identity/entities/account.entity';
import { AccountStatus } from '../../identity/enums/account-status.enum';
import {
  PARTNER_SCOPE_KEY,
  PartnerAuthenticatedRequest,
} from '../decorators/require-partner-scope.decorator';
import { PartnerAccess } from '../entities/partner-access.entity';
import { PartnerApiKey } from '../entities/partner-api-key.entity';
import { PartnerRequestLog } from '../entities/partner-request-log.entity';
import { PartnerScope } from '../enums/partner-scope.enum';
import { PartnerApiKeyService } from '../services/partner-api-key.service';
import { PartnerRateLimitService } from '../services/partner-rate-limit.service';
import { isIpAllowed, normalizeIp } from '../utils/ip-match.util';

@Injectable()
export class PartnerApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(PartnerApiKey)
    private readonly partnerApiKeyRepository: Repository<PartnerApiKey>,
    @InjectRepository(PartnerAccess)
    private readonly partnerAccessRepository: Repository<PartnerAccess>,
    @InjectRepository(Account)
    private readonly accountRepository: Repository<Account>,
    private readonly partnerApiKeyService: PartnerApiKeyService,
    private readonly partnerRateLimitService: PartnerRateLimitService,
    @Optional()
    @InjectRepository(PartnerRequestLog)
    private readonly partnerRequestLogRepository?: Repository<PartnerRequestLog>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const startedAt = Date.now();
    const req = context
      .switchToHttp()
      .getRequest<PartnerAuthenticatedRequest>();
    const res = context.switchToHttp().getResponse<Response>();

    try {
      const headerValue = req.headers['x-api-key'];
      const rawKey = Array.isArray(headerValue) ? headerValue[0] : headerValue;

      if (!rawKey || typeof rawKey !== 'string' || !rawKey.trim()) {
        throw new UnauthorizedException({
          success: false,
          data: null,
          message: 'Missing X-API-Key header.',
          errorCode: 'MISSING_API_KEY',
        });
      }

      const trimmedKey = rawKey.trim();
      req.partnerLogMeta = {
        keyPrefix: trimmedKey.slice(0, 16),
      };

      const keyHash = this.partnerApiKeyService.hashApiKey(trimmedKey);
      const apiKey = await this.partnerApiKeyRepository.findOne({
        where: { keyHash },
      });
      if (!apiKey) {
        throw new UnauthorizedException({
          success: false,
          data: null,
          message: 'Invalid partner API key.',
          errorCode: 'INVALID_API_KEY',
        });
      }

      req.partnerLogMeta = {
        accountId: apiKey.accountId,
        apiKeyId: apiKey.id,
        keyPrefix: apiKey.keyPrefix,
      };

      const now = new Date();
      if (!apiKey.isActive || apiKey.revokedAt) {
        throw new UnauthorizedException({
          success: false,
          data: null,
          message: 'Partner API key has been revoked.',
          errorCode: 'REVOKED_API_KEY',
        });
      }
      if (apiKey.expiresAt && apiKey.expiresAt <= now) {
        throw new UnauthorizedException({
          success: false,
          data: null,
          message: 'Partner API key has expired.',
          errorCode: 'EXPIRED_API_KEY',
        });
      }

      const account = await this.accountRepository.findOne({
        where: { id: apiKey.accountId },
        relations: { role: true },
      });
      if (
        !account ||
        account.status !== AccountStatus.ACTIVE ||
        getEffectiveRoleCode(account.role?.code) !== 'USER'
      ) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: 'Partner account is inactive or unauthorized.',
          errorCode: 'ACCOUNT_INACTIVE',
        });
      }

      const access = await this.partnerAccessRepository.findOne({
        where: { accountId: apiKey.accountId },
      });
      if (!access || !access.enabled) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: 'Partner API access is disabled for this account.',
          errorCode: 'PARTNER_ACCESS_DISABLED',
        });
      }

      const clientIp = req.ip || req.socket?.remoteAddress || '';
      if (!isIpAllowed(clientIp, access.ipWhitelist)) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: 'Client IP address is not allowed by partner whitelist.',
          errorCode: 'IP_NOT_ALLOWED',
        });
      }

      const effectiveScopes = (apiKey.scopes ?? []).filter((scope) =>
        (access.allowedScopes ?? []).includes(scope),
      );
      const requiredScope = this.reflector.getAllAndOverride<
        PartnerScope | undefined
      >(PARTNER_SCOPE_KEY, [context.getHandler(), context.getClass()]);

      if (requiredScope && !effectiveScopes.includes(requiredScope)) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: `Insufficient partner scope: ${requiredScope}`,
          errorCode: 'INSUFFICIENT_SCOPE',
        });
      }

      await this.partnerRateLimitService.consume(
        apiKey.id,
        access.rateLimitPerMinute || 60,
        res,
      );

      if (
        !apiKey.lastUsedAt ||
        now.getTime() - apiKey.lastUsedAt.getTime() > 60_000
      ) {
        try {
          await this.partnerApiKeyRepository.update(
            { id: apiKey.id },
            { lastUsedAt: now },
          );
        } catch {
          // Best-effort lastUsedAt update should not block authenticated calls.
        }
      }

      req.partnerAuth = {
        accountId: apiKey.accountId,
        apiKeyId: apiKey.id,
        keyPrefix: apiKey.keyPrefix,
        effectiveScopes,
        rateLimitPerMinute: access.rateLimitPerMinute,
      };

      return true;
    } catch (error) {
      await this.logGuardFailure(req, error, Date.now() - startedAt);
      throw error;
    }
  }

  private async logGuardFailure(
    req: PartnerAuthenticatedRequest,
    error: unknown,
    durationMs: number,
  ): Promise<void> {
    if (!this.partnerRequestLogRepository) {
      return;
    }
    try {
      const statusCode =
        error instanceof HttpException
          ? error.getStatus()
          : HttpStatus.INTERNAL_SERVER_ERROR;
      const responsePayload =
        error instanceof HttpException ? error.getResponse() : null;
      const errorCode =
        typeof responsePayload === 'object' &&
        responsePayload !== null &&
        'errorCode' in responsePayload &&
        typeof (responsePayload as { errorCode?: unknown }).errorCode ===
          'string'
          ? (responsePayload as { errorCode: string }).errorCode
          : null;
      const userAgentHeader = req.headers['user-agent'];
      const userAgent =
        typeof userAgentHeader === 'string'
          ? userAgentHeader.slice(0, 255)
          : null;
      const rawPath = (req.originalUrl || req.url || req.path || '').split(
        '?',
      )[0];

      await this.partnerRequestLogRepository.save(
        this.partnerRequestLogRepository.create({
          accountId: req.partnerLogMeta?.accountId ?? null,
          apiKeyId: req.partnerLogMeta?.apiKeyId ?? null,
          keyPrefix: req.partnerLogMeta?.keyPrefix ?? null,
          method: (req.method || 'GET').slice(0, 10),
          path: rawPath.slice(0, 255),
          statusCode,
          errorCode,
          ipAddress: normalizeIp(req.ip || req.socket?.remoteAddress) || null,
          userAgent,
          durationMs: Math.max(0, durationMs),
        }),
      );
    } catch {
      // Request logging must never fail the request pipeline.
    }
  }
}
