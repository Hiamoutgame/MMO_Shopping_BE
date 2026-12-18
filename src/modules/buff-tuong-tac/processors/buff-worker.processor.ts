import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import type { Job } from 'bull';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { BuffRequest } from '../entities/buff-request.entity';
import { RequestStatus } from '../enums/request-status.enum';
import {
  TangTuongTacApiService,
  TangTuongTacOrderUnconfirmed,
} from '../../external-integrations/services/tang-tuong-tac-api.service';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { BuffStatusPollerService } from '../services/buff-status-poller.service';

export interface BuffWorkerJobData {
  buffRequestId: string;
}

@Processor('buff-requests')
export class BuffWorkerProcessor {
  private readonly logger = new Logger(BuffWorkerProcessor.name);

  constructor(
    @InjectRepository(BuffRequest)
    private readonly buffRequestRepository: Repository<BuffRequest>,
    private readonly tangTuongTacApiService: TangTuongTacApiService,
    private readonly cryptoService: CryptoService,
    private readonly statusPoller: BuffStatusPollerService,
  ) {}

  @Process('create-buff-order')
  async handleCreateBuffOrder({
    data: { buffRequestId },
  }: Job<BuffWorkerJobData>): Promise<void> {
    const request = await this.buffRequestRepository.findOne({
      where: { id: buffRequestId },
      relations: { campaign: true },
    });
    if (!request || request.status !== RequestStatus.PENDING) return;

    const pending = {
      id: request.id,
      status: RequestStatus.PENDING,
      externalOrderId: IsNull(),
    };
    const claimed = await this.buffRequestRepository.update(pending, {
      status: RequestStatus.CHECKING,
    });
    if (!claimed.affected) return;

    const checking = { ...pending, status: RequestStatus.CHECKING };
    const submission = request.externalSubmission;
    const serviceId =
      submission?.serviceId ?? request.campaign.externalServiceId;
    let orderId: number;
    try {
      if (
        !serviceId ||
        (!submission &&
          request.campaign.externalServiceType === 'Custom Comments')
      ) {
        throw new Error('Missing compatible provider order configuration');
      }
      const link = this.cryptoService.decryptJson<string>(
        request.encryptedTarget,
      );
      const response =
        submission?.type === 'Custom Comments'
          ? await this.tangTuongTacApiService.createOrder({
              type: submission.type,
              serviceId,
              link,
              comments: this.cryptoService
                .decryptJson<string[]>(submission.encryptedComments)
                .join('\n'),
            })
          : await this.tangTuongTacApiService.createOrder({
              type: 'Default',
              serviceId,
              link,
              quantity: request.requestedQuantity,
            });
      orderId = response.order;
    } catch (error) {
      const unconfirmed = error instanceof TangTuongTacOrderUnconfirmed;
      const reason = unconfirmed
        ? 'PROVIDER_ORDER_UNCONFIRMED'
        : 'PROVIDER_ORDER_FAILED';
      const metadata: BuffRequest['metadata'] = {
        ...request.metadata,
        submissionError: reason,
      };
      await this.buffRequestRepository.update(checking, {
        status: unconfirmed ? RequestStatus.CHECKING : RequestStatus.FAILED,
        metadata,
      });
      this.logger.warn(`Buff request ${request.id}: ${reason}`);
      return;
    }

    try {
      const updated = await this.buffRequestRepository.update(checking, {
        status: RequestStatus.PROCESSING,
        externalOrderId: String(orderId),
      });
      if (updated.affected) {
        this.statusPoller.requestReload();
      } else {
        this.logger.error(
          `Reconcile buff request ${request.id} with provider order ${orderId}`,
        );
      }
    } catch {
      this.logger.error(
        `Could not save provider order ${orderId} for buff request ${request.id}; reconcile the request`,
      );
    }
  }
}
