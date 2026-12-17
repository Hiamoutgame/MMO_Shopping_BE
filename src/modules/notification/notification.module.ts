import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { NotificationService } from './services/notification/notification.service';
import { NotificationWorker } from './workers/notification.worker';

@Module({
  imports: [
    BullModule.registerQueue({
      name: 'notification',
    }),
  ],
  providers: [NotificationService, NotificationWorker],
  exports: [NotificationService, BullModule],
})
export class NotificationModule {}
