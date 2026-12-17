import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import type { Request } from 'express';
import { PartnerScope } from '../enums/partner-scope.enum';

export const PARTNER_SCOPE_KEY = 'partner_required_scope';

export interface PartnerAuthContext {
  accountId: string;
  apiKeyId: string;
  keyPrefix: string;
  effectiveScopes: PartnerScope[];
  rateLimitPerMinute: number;
}

export interface PartnerAuthenticatedRequest extends Request {
  partnerAuth?: PartnerAuthContext;
  partnerLogMeta?: {
    accountId?: string | null;
    apiKeyId?: string | null;
    keyPrefix?: string | null;
  };
}

export const RequirePartnerScope = (scope: PartnerScope) =>
  SetMetadata(PARTNER_SCOPE_KEY, scope);

export const PartnerAuth = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): PartnerAuthContext => {
    const req = ctx.switchToHttp().getRequest<PartnerAuthenticatedRequest>();
    return req.partnerAuth!;
  },
);
