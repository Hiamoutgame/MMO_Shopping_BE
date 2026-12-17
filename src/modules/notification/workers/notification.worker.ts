import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import type { Job } from 'bull';
import {
  LoopAnimationData,
  NotificationService,
} from '../services/notification/notification.service';

@Processor('notification')
export class NotificationWorker {
  private readonly logger = new Logger(NotificationWorker.name);

  constructor(private readonly notificationService: NotificationService) {}

  @Process('push-loop-animation')
  async handlePushLoopAnimation(job: Job<LoopAnimationData>) {
    this.logger.log(
      `Processing notification job ${job.id} for ${job.data.customerName}`,
    );

    try {
      await this.notificationService.pushLoopAnimation(job.data);
      this.logger.log(`Notification job ${job.id} completed`);
    } catch (error) {
      this.logger.error(
        `Notification job ${job.id} failed: ${error instanceof Error ? error.message : String(error)}`,
        error instanceof Error ? error.stack : undefined,
      );
      throw error;
    }
  }
}
