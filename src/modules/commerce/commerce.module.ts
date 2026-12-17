import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bull';
import { FinanceModule } from '../finance/finance.module';
import { IdentityModule } from '../identity/identity.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ShoppingModule } from '../shopping/shopping.module';
import { SystemModule } from '../system/system.module';
import {
  AdminCommerceController,
  CommerceController,
  CommerceDirectPaymentController,
} from './controllers/commerce.controller';
import { ProductReviewController } from './controllers/product-review.controller';
import { OrderItem } from './entities/order-item.entity';
import { Order } from './entities/order.entity';
import { VoucherRedemption } from './entities/voucher-redemption.entity';
import { Voucher } from './entities/voucher.entity';
import { ProductReview } from './entities/product-review.entity';
import { CommerceService } from './services/commerce.service';
import { ProductReviewService } from './services/product-review.service';
import { PaymentTimeoutWorker } from './workers/payment-timeout.worker';
import { OrderDeliveryWorker } from './workers/order-delivery.worker';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Voucher,
      VoucherRedemption,
      Order,
      OrderItem,
      ProductReview,
    ]),
    ScheduleModule.forRoot(),
    BullModule.registerQueue({
      name: 'order-delivery',
    }),
    ShoppingModule,
    forwardRef(() => FinanceModule),
    IdentityModule,
    InventoryModule,
    SystemModule,
  ],
  controllers: [
    CommerceController,
    CommerceDirectPaymentController,
    AdminCommerceController,
    ProductReviewController,
  ],
  providers: [
    CommerceService,
    ProductReviewService,
    PaymentTimeoutWorker,
    OrderDeliveryWorker,
  ],
  exports: [TypeOrmModule, CommerceService, ProductReviewService],
})
export class CommerceModule {}
