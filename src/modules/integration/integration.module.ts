import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CryptoService } from '../../common/crypto/crypto.service';
import { IdentityModule } from '../identity/identity.module';
import { SystemModule } from '../system/system.module';
import { AdminIntegrationController } from './controllers/admin-integration.controller';
import { IntegrationEndpoint } from './entities/integration-endpoint.entity';
import { IntegrationService } from './services/integration.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([IntegrationEndpoint]),
    IdentityModule,
    SystemModule,
  ],
  controllers: [AdminIntegrationController],
  providers: [IntegrationService, CryptoService],
  exports: [TypeOrmModule, IntegrationService],
})
export class IntegrationModule {}
