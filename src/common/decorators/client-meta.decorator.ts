import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export interface ClientMeta {
  ip: string | null;
  userAgent: string | null;
}

export const ClientMeta = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): ClientMeta => {
    const request = ctx.switchToHttp().getRequest<Request>();
    const rawUa = request.headers['user-agent'];
    const userAgent: string | null = Array.isArray(rawUa)
      ? typeof rawUa[0] === 'string'
        ? rawUa[0]
        : null
      : typeof rawUa === 'string'
        ? rawUa
        : null;
    return {
      ip: request.ip || request.socket?.remoteAddress || null,
      userAgent: userAgent ? userAgent.slice(0, 500) : null,
    };
  },
);
