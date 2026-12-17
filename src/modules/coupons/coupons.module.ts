import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CouponUsage } from './entities/coupon-usage.entity';
import { CouponProduct } from './entities/coupon-product.entity';
import { CouponsService } from './services/coupons.service';
import { CouponsController } from './controllers/coupons.controller';
import { Voucher } from '../commerce/entities/voucher.entity';
import { VoucherRedemption } from '../commerce/entities/voucher-redemption.entity';
import { Account } from '../identity/entities/account.entity';
import { IdentityModule } from '../identity/identity.module';
import { Order } from '../commerce/entities/order.entity';
import { Product } from '../catalog/entities/product.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CouponUsage,
      CouponProduct,
      Voucher,
      VoucherRedemption,
      Account,
      Order,
      Product,
    ]),
    IdentityModule,
  ],
  providers: [CouponsService],
  controllers: [CouponsController],
  exports: [CouponsService],
})
export class CouponsModule {}
