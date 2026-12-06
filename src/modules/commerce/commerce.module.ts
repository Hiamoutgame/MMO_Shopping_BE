import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScheduleModule } from '@nestjs/schedule';
import { FinanceModule } from '../finance/finance.module';
import { IdentityModule } from '../identity/identity.module';
import { InventoryModule } from '../inventory/inventory.module';
import { ShoppingModule } from '../shopping/shopping.module';
import { SystemModule } from '../system/system.module';
import {
  AdminCommerceController,
  CommerceController,
} from './controllers/commerce.controller';
import { OrderItem } from './entities/order-item.entity';
import { Order } from './entities/order.entity';
import { VoucherRedemption } from './entities/voucher-redemption.entity';
import { Voucher } from './entities/voucher.entity';
import { CommerceService } from './services/commerce.service';
import { PaymentTimeoutWorker } from './workers/payment-timeout.worker';

@Module({
  imports: [
    TypeOrmModule.forFeature([Voucher, VoucherRedemption, Order, OrderItem]),
    ScheduleModule.forRoot(),
    ShoppingModule,
    FinanceModule,
    IdentityModule,
    InventoryModule,
    SystemModule,
  ],
  controllers: [CommerceController, AdminCommerceController],
  providers: [CommerceService, PaymentTimeoutWorker],
  exports: [TypeOrmModule, CommerceService],
})
export class CommerceModule {}
