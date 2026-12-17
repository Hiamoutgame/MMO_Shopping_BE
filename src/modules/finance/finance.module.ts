import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bull';
import { CryptoService } from '../../common/crypto/crypto.service';
import { IdentityModule } from '../identity/identity.module';
import { SystemModule } from '../system/system.module';
import { InventoryModule } from '../inventory/inventory.module';
import { NotificationModule } from '../notification/notification.module';
import { ShoppingModule } from '../shopping/shopping.module';
import { Order } from '../commerce/entities/order.entity';
import {
  AdminFinanceController,
  FinanceController,
  SepayWebhookController,
} from './controllers/finance.controller';
import { AdminBalanceController } from './controllers/admin-balance.controller';
import { PaymentTransaction } from './entities/payment-transaction.entity';
import { PaymentWebhookEvent } from './entities/payment-webhook-event.entity';
import { WalletTransaction } from './entities/wallet-transaction.entity';
import { Wallet } from './entities/wallet.entity';
import { DepositService } from './services/deposit.service';
import { DirectPaymentHandler } from './services/direct-payment-handler.service';
import { FinanceService } from './services/finance.service';
import { SepayClientService } from './services/sepay-client.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Wallet,
      PaymentTransaction,
      WalletTransaction,
      PaymentWebhookEvent,
      Order,
    ]),
    BullModule.registerQueue({
      name: 'order-delivery',
    }),
    IdentityModule,
    SystemModule,
    InventoryModule,
    NotificationModule,
    ShoppingModule,
  ],
  controllers: [
    FinanceController,
    SepayWebhookController,
    AdminFinanceController,
    AdminBalanceController,
  ],
  providers: [
    FinanceService,
    DepositService,
    DirectPaymentHandler,
    SepayClientService,
    CryptoService,
  ],
  exports: [TypeOrmModule, FinanceService, SepayClientService],
})
export class FinanceModule {}
