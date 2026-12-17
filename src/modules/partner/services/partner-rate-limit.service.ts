import {
  HttpException,
  HttpStatus,
  Injectable,
  Optional,
} from '@nestjs/common';
import type { Response } from 'express';
import { RedisService } from '../../../common/services/redis.service';

interface MemoryBucket {
  count: number;
  expiresAt: number;
}

@Injectable()
export class PartnerRateLimitService {
  private readonly memoryBuckets = new Map<string, MemoryBucket>();

  constructor(@Optional() private readonly redisService?: RedisService) {}

  async consume(
    apiKeyId: string,
    limitPerMinute: number,
    response?: Response,
  ): Promise<void> {
    const now = Date.now();
    const bucket = Math.floor(now / 60_000);
    const resetSeconds = Math.max(1, 60 - Math.floor((now % 60_000) / 1000));
    const key = `partner:rl:${apiKeyId}:${bucket}`;

    let currentCount = 0;
    let usedRedis = false;

    if (this.redisService) {
      try {
        currentCount = await this.redisService.incr(key);
        if (currentCount === 1) {
          await this.redisService.expire(key, 60);
        }
        usedRedis = true;
      } catch {
        usedRedis = false;
      }
    }

    if (!usedRedis) {
      this.pruneExpired(now);
      const existing = this.memoryBuckets.get(key);
      if (!existing || existing.expiresAt <= now) {
        currentCount = 1;
        this.memoryBuckets.set(key, {
          count: 1,
          expiresAt: (bucket + 1) * 60_000,
        });
      } else {
        existing.count += 1;
        currentCount = existing.count;
      }
    }

    if (currentCount > limitPerMinute) {
      if (response) {
        response.setHeader('Retry-After', String(resetSeconds));
      }
      throw new HttpException(
        {
          success: false,
          data: null,
          message: 'Partner API rate limit exceeded.',
          errorCode: 'RATE_LIMITED',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private pruneExpired(now: number) {
    if (this.memoryBuckets.size < 500) {
      return;
    }
    for (const [key, value] of this.memoryBuckets.entries()) {
      if (value.expiresAt <= now) {
        this.memoryBuckets.delete(key);
      }
    }
  }
}
