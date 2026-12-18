import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Not, IsNull, MoreThan } from 'typeorm';
import { BuffRequest } from '../entities/buff-request.entity';
import {
  OPEN_REQUEST_STATUSES,
  RequestStatus,
} from '../enums/request-status.enum';
import { TangTuongTacApiService } from '../../external-integrations/services/tang-tuong-tac-api.service';

/**
 * Đơn buff đang chạy được giữ trong bộ nhớ: mỗi lượt chỉ gọi nhà cung cấp và
 * chỉ ghi DB khi trạng thái hoặc số lượng đổi. Neon tự tắt sau 5 phút không có
 * query, nên query DB mỗi 30 giây giữ DB thức 24/7. Danh sách được đọc lại từ
 * DB khi khởi động, khi worker vừa gửi đơn (requestReload), khi ghi thất bại
 * và một lần mỗi ngày.
 */
@Injectable()
export class BuffStatusPollerService {
  private readonly logger = new Logger(BuffStatusPollerService.name);
  private readonly BATCH_SIZE = 50;
  private readonly MAX_POLL_AGE_DAYS = 7;
  private readonly active = new Map<string, BuffRequest>();
  private reloadNeeded = true;
  private hasMoreThanBatch = false;

  constructor(
    @InjectRepository(BuffRequest)
    private readonly buffRequestRepository: Repository<BuffRequest>,
    private readonly tangTuongTacApiService: TangTuongTacApiService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  requestReload(): void {
    this.reloadNeeded = true;
  }

  @Cron('*/30 * * * * *', { waitForCompletion: true })
  async pollBuffRequestStatuses(): Promise<void> {
    if (this.reloadNeeded) {
      this.reloadNeeded = false;
      try {
        await this.reload();
      } catch (error) {
        this.reloadNeeded = true;
        this.logger.error(`Failed to load buff requests: ${String(error)}`);
        return;
      }
    }
    if (this.active.size === 0) return;

    const cutoff = this.pollCutoff();
    for (const request of [...this.active.values()]) {
      if (request.joinedAt <= cutoff) {
        this.active.delete(request.id);
        continue;
      }
      try {
        await this.updateBuffRequestStatus(request);
        await this.sleep(200);
      } catch (error) {
        this.logger.error(
          `Failed to poll status for request ${request.id}`,
          error instanceof Error ? error.stack : String(error),
        );
      }
    }
  }

  private async reload(): Promise<void> {
    const requests = await this.buffRequestRepository.find({
      where: {
        status: In([RequestStatus.CHECKING, RequestStatus.PROCESSING]),
        externalOrderId: Not(IsNull()),
        joinedAt: MoreThan(this.pollCutoff()),
      },
      take: this.BATCH_SIZE,
      order: { joinedAt: 'ASC' },
    });
    this.active.clear();
    for (const request of requests) {
      this.active.set(request.id, request);
    }
    // Còn đơn ngoài lô đầu: đọc lại khi lô này vơi.
    this.hasMoreThanBatch = requests.length === this.BATCH_SIZE;
  }

  private finish(requestId: string): void {
    this.active.delete(requestId);
    if (this.hasMoreThanBatch) this.reloadNeeded = true;
  }

  private pollCutoff(): Date {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - this.MAX_POLL_AGE_DAYS);
    return cutoff;
  }

  private async updateBuffRequestStatus(request: BuffRequest): Promise<void> {
    if (!request.externalOrderId) {
      return;
    }

    const externalOrderId = parseInt(request.externalOrderId, 10);
    const statusResponse =
      await this.tangTuongTacApiService.getOrderStatus(externalOrderId);

    const remaining = Math.max(
      0,
      Math.min(request.requestedQuantity, statusResponse.remains),
    );
    let completedQuantity = request.requestedQuantity - remaining;
    let failedQuantity = 0;

    let newStatus: RequestStatus = request.status;

    switch (statusResponse.status.toLowerCase()) {
      case 'completed':
        newStatus = RequestStatus.COMPLETED;
        completedQuantity = request.requestedQuantity;
        break;
      case 'partial':
        newStatus = RequestStatus.PARTIAL_SUCCESS;
        failedQuantity = remaining;
        break;
      case 'processing':
      case 'in progress':
        newStatus = RequestStatus.PROCESSING;
        break;
      case 'pending':
        newStatus = RequestStatus.PROCESSING;
        break;
      case 'canceled':
      case 'cancelled':
        newStatus = RequestStatus.CANCELLED;
        failedQuantity = remaining;
        break;
      case 'refunded':
      case 'failed':
        newStatus = RequestStatus.FAILED;
        failedQuantity = remaining;
        break;
      default:
        this.logger.warn(
          `Unknown external status: ${statusResponse.status} for request ${request.id}`,
        );
        return;
    }

    const unchanged =
      newStatus === request.status &&
      completedQuantity === request.completedQuantity &&
      failedQuantity === request.failedQuantity;
    if (unchanged) return;

    const metadata: BuffRequest['metadata'] = {
      ...request.metadata,
      externalStatus: statusResponse.status,
      externalCharge: statusResponse.charge,
      externalStartCount: statusResponse.start_count,
    };
    const result = await this.buffRequestRepository.update(
      {
        id: request.id,
        status: request.status,
        externalOrderId: request.externalOrderId,
      },
      {
        status: newStatus,
        completedQuantity,
        failedQuantity,
        metadata,
      },
    );
    if (!result.affected) {
      // Có nơi khác (admin) vừa đổi yêu cầu: bản trong bộ nhớ đã cũ.
      this.active.delete(request.id);
      this.reloadNeeded = true;
      return;
    }

    this.logger.log(
      `Updated request ${request.id}: ${request.status} -> ${newStatus}, completed: ${completedQuantity}/${request.requestedQuantity}`,
    );
    if (OPEN_REQUEST_STATUSES.includes(newStatus)) {
      Object.assign(request, {
        status: newStatus,
        completedQuantity,
        failedQuantity,
        metadata,
      });
    } else {
      this.finish(request.id);
    }
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
