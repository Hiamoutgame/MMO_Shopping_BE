import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CryptoService } from '../../common/crypto/crypto.service';
import { FinanceModule } from '../finance/finance.module';
import { IdentityModule } from '../identity/identity.module';
import { IntegrationEndpoint } from '../integration/entities/integration-endpoint.entity';
import { SystemModule } from '../system/system.module';
import {
  AdminSupportCodeRequestsController,
  SupportCodeRequestsController,
  ToolCallbacksController,
} from './controllers/automation.controller';
import { SupportCodeRequest } from './entities/support-code-request.entity';
import { SupportDispatch } from './entities/support-dispatch.entity';
import { AutomationService } from './services/automation.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      SupportCodeRequest,
      SupportDispatch,
      IntegrationEndpoint,
    ]),
    IdentityModule,
    FinanceModule,
    SystemModule,
  ],
  controllers: [
    SupportCodeRequestsController,
    AdminSupportCodeRequestsController,
    ToolCallbacksController,
  ],
  providers: [AutomationService, CryptoService],
  exports: [TypeOrmModule, AutomationService],
})
export class AutomationModule {}
