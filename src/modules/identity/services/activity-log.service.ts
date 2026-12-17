import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { redactSecrets } from '../../../common/utils/redact';
import { QueryActivityLogDto } from '../dto/query-activity-log.dto';
import { UserActivityLog } from '../entities/user-activity-log.entity';
import { UserActivityAction } from '../enums/user-activity-action.enum';

export interface RecordActivityInput {
  accountId?: string | null;
  action: UserActivityAction;
  ipAddress?: string | null;
  userAgent?: string | null;
  refType?: string | null;
  refId?: string | null;
  metadata?: Record<string, unknown> | null;
}

@Injectable()
export class ActivityLogService {
  private readonly logger = new Logger(ActivityLogService.name);

  constructor(
    @InjectRepository(UserActivityLog)
    private readonly activityLogRepository: Repository<UserActivityLog>,
  ) {}

  async record(input: RecordActivityInput): Promise<void> {
    try {
      const truncatedUa = input.userAgent
        ? input.userAgent.slice(0, 500)
        : null;
      const sanitizedMetadata = input.metadata
        ? (redactSecrets(input.metadata) as Record<string, unknown>)
        : null;

      await this.activityLogRepository.save(
        this.activityLogRepository.create({
          accountId: input.accountId ?? null,
          action: input.action,
          ipAddress: input.ipAddress ?? null,
          userAgent: truncatedUa,
          refType: input.refType ?? null,
          refId: input.refId ?? null,
          metadata: sanitizedMetadata,
        }),
      );
    } catch (error) {
      this.logger.warn(
        `Failed to record activity log (${input.action}): ${
          error instanceof Error ? error.message : 'unknown error'
        }`,
      );
    }
  }

  async list(query: QueryActivityLogDto) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const pageSize = query.pageSize && query.pageSize > 0 ? query.pageSize : 20;

    const qb = this.activityLogRepository
      .createQueryBuilder('log')
      .orderBy('log.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    if (query.action) {
      qb.andWhere('log.action = :action', { action: query.action });
    }
    if (query.accountId) {
      qb.andWhere('log.accountId = :accountId', {
        accountId: query.accountId,
      });
    }
    if (query.ip) {
      qb.andWhere('log.ipAddress = :ip', { ip: query.ip });
    }
    if (query.from) {
      qb.andWhere('log.createdAt >= :from', { from: new Date(query.from) });
    }
    if (query.to) {
      qb.andWhere('log.createdAt <= :to', { to: new Date(query.to) });
    }

    const [items, total] = await qb.getManyAndCount();
    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }
}
