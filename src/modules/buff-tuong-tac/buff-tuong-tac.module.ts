import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { ScheduleModule } from '@nestjs/schedule';
import { BuffCampaign } from './entities/buff-campaign.entity';
import { BuffRequest } from './entities/buff-request.entity';
import { BuffTuongTacService } from './services/buff-tuong-tac.service';
import { BuffStatusPollerService } from './services/buff-status-poller.service';
import { BuffTuongTacController } from './controllers/buff-tuong-tac.controller';
import { AdminCampaignController } from './controllers/admin-campaign.controller';
import { BuffRequestController } from './controllers/buff-request.controller';
import { BuffWorkerProcessor } from './processors/buff-worker.processor';
import { Product } from '../catalog/entities/product.entity';
import { IdentityModule } from '../identity/identity.module';
import { PricingModule } from '../pricing/pricing.module';
import { ExternalIntegrationsModule } from '../external-integrations/external-integrations.module';
import { CryptoService } from '../../common/crypto/crypto.service';
import { SystemModule } from '../system/system.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([BuffCampaign, BuffRequest, Product]),
    BullModule.registerQueue({
      name: 'buff-requests',
    }),
    ScheduleModule.forRoot(),
    IdentityModule,
    PricingModule,
    ExternalIntegrationsModule,
    SystemModule,
  ],
  providers: [
    BuffTuongTacService,
    BuffStatusPollerService,
    BuffWorkerProcessor,
    CryptoService,
  ],
  controllers: [
    BuffTuongTacController,
    AdminCampaignController,
    BuffRequestController,
  ],
  exports: [BuffTuongTacService],
})
export class BuffTuongTacModule {}
