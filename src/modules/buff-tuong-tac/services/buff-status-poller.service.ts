import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In, Not, IsNull, MoreThan } from 'typeorm';
import { BuffRequest } from '../entities/buff-request.entity';
import { RequestStatus } from '../enums/request-status.enum';
import { TangTuongTacApiService } from '../../external-integrations/services/tang-tuong-tac-api.service';

@Injectable()
export class BuffStatusPollerService {
  private readonly logger = new Logger(BuffStatusPollerService.name);
  private readonly BATCH_SIZE = 50;
  private readonly MAX_POLL_AGE_DAYS = 7;

  constructor(
    @InjectRepository(BuffRequest)
    private readonly buffRequestRepository: Repository<BuffRequest>,
    private readonly tangTuongTacApiService: TangTuongTacApiService,
  ) {}

  @Cron('*/30 * * * * *', { waitForCompletion: true })
  async pollBuffRequestStatuses(): Promise<void> {
    this.logger.log('Starting buff request status polling');

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - this.MAX_POLL_AGE_DAYS);

    const processingRequests = await this.buffRequestRepository.find({
      where: {
        status: In([RequestStatus.CHECKING, RequestStatus.PROCESSING]),
        externalOrderId: Not(IsNull()),
        joinedAt: MoreThan(cutoffDate),
      },
      take: this.BATCH_SIZE,
      order: { joinedAt: 'ASC' },
    });

    if (processingRequests.length === 0) {
      this.logger.log('No buff requests to poll');
      return;
    }

    this.logger.log(`Polling ${processingRequests.length} buff requests`);

    for (const request of processingRequests) {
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

    this.logger.log('Buff request status polling completed');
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

    const metadata: BuffRequest['metadata'] = {
      ...request.metadata,
      lastPolledAt: new Date().toISOString(),
      externalStatus: statusResponse.status,
      externalCharge: statusResponse.charge,
      externalStartCount: statusResponse.start_count,
    };
    await this.buffRequestRepository.update(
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

    this.logger.log(
      `Updated request ${request.id}: ${request.status} -> ${newStatus}, completed: ${completedQuantity}/${request.requestedQuantity}`,
    );
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
