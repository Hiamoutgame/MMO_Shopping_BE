import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BuffTuongTacSeedService } from './buff-tuong-tac-seed.service';
import { PriceTier } from '../../modules/pricing/entities/price-tier.entity';
import { PriceRule } from '../../modules/pricing/entities/price-rule.entity';
import { Voucher } from '../../modules/commerce/entities/voucher.entity';
import { Product } from '../../modules/catalog/entities/product.entity';
import { Account } from '../../modules/identity/entities/account.entity';
import { Role } from '../../modules/identity/entities/role.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      PriceTier,
      PriceRule,
      Voucher,
      Product,
      Account,
      Role,
    ]),
  ],
  providers: [BuffTuongTacSeedService],
  exports: [BuffTuongTacSeedService],
})
export class SeedModule {}
