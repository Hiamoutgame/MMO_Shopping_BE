import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from '../catalog/entities/product.entity';
import { CatalogModule } from '../catalog/catalog.module';
import { CommerceModule } from '../commerce/commerce.module';
import { OrderItem } from '../commerce/entities/order-item.entity';
import { Order } from '../commerce/entities/order.entity';
import { FinanceModule } from '../finance/finance.module';
import { Account } from '../identity/entities/account.entity';
import { IdentityModule } from '../identity/identity.module';
import { InventoryItem } from '../inventory/entities/inventory-item.entity';
import { InventoryModule } from '../inventory/inventory.module';
import { SystemModule } from '../system/system.module';
import { AdminPartnerController } from './controllers/admin-partner.controller';
import { MePartnerController } from './controllers/me-partner.controller';
import { PartnerApiController } from './controllers/partner-api.controller';
import { PartnerAccess } from './entities/partner-access.entity';
import { PartnerApiKey } from './entities/partner-api-key.entity';
import { PartnerRequestLog } from './entities/partner-request-log.entity';
import { PartnerApiKeyGuard } from './guards/partner-api-key.guard';
import { PartnerRequestLogInterceptor } from './interceptors/partner-request-log.interceptor';
import { PartnerAccessService } from './services/partner-access.service';
import { PartnerApiKeyService } from './services/partner-api-key.service';
import { PartnerCommerceService } from './services/partner-commerce.service';
import { PartnerRateLimitService } from './services/partner-rate-limit.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PartnerAccess,
      PartnerApiKey,
      PartnerRequestLog,
      Account,
      Product,
      InventoryItem,
      Order,
      OrderItem,
    ]),
    IdentityModule,
    CatalogModule,
    InventoryModule,
    CommerceModule,
    FinanceModule,
    SystemModule,
  ],
  controllers: [
    AdminPartnerController,
    MePartnerController,
    PartnerApiController,
  ],
  providers: [
    PartnerAccessService,
    PartnerApiKeyService,
    PartnerRateLimitService,
    PartnerCommerceService,
    PartnerApiKeyGuard,
    PartnerRequestLogInterceptor,
  ],
  exports: [
    TypeOrmModule,
    PartnerAccessService,
    PartnerApiKeyService,
    PartnerCommerceService,
  ],
})
export class PartnerModule {}
