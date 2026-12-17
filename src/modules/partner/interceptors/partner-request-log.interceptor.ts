import {
  CallHandler,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { Response } from 'express';
import { Observable, catchError, tap, throwError } from 'rxjs';
import { Repository } from 'typeorm';
import { PartnerAuthenticatedRequest } from '../decorators/require-partner-scope.decorator';
import { PartnerRequestLog } from '../entities/partner-request-log.entity';
import { normalizeIp } from '../utils/ip-match.util';

@Injectable()
export class PartnerRequestLogInterceptor implements NestInterceptor {
  constructor(
    @InjectRepository(PartnerRequestLog)
    private readonly partnerRequestLogRepository: Repository<PartnerRequestLog>,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context
      .switchToHttp()
      .getRequest<PartnerAuthenticatedRequest>();
    const res = context.switchToHttp().getResponse<Response>();
    const rawPath = (req.originalUrl || req.url || req.path || '').split(
      '?',
    )[0];

    if (rawPath.endsWith('/v1/partner/docs') || rawPath.endsWith('/docs')) {
      return next.handle();
    }

    const startedAt = Date.now();

    return next.handle().pipe(
      tap(() => {
        void this.persistLog(
          req,
          res.statusCode || HttpStatus.OK,
          null,
          Date.now() - startedAt,
        );
      }),
      catchError((error: unknown) => {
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

        void this.persistLog(
          req,
          statusCode,
          errorCode,
          Date.now() - startedAt,
        );
        return throwError(() => error);
      }),
    );
  }

  private async persistLog(
    req: PartnerAuthenticatedRequest,
    statusCode: number,
    errorCode: string | null,
    durationMs: number,
  ): Promise<void> {
    try {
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
          accountId:
            req.partnerAuth?.accountId ?? req.partnerLogMeta?.accountId ?? null,
          apiKeyId:
            req.partnerAuth?.apiKeyId ?? req.partnerLogMeta?.apiKeyId ?? null,
          keyPrefix:
            req.partnerAuth?.keyPrefix ?? req.partnerLogMeta?.keyPrefix ?? null,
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
      // Logging failure must never break partner responses.
    }
  }
}
