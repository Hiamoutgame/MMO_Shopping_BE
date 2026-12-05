import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BuffCampaign } from './entities/buff-campaign.entity';
import { BuffParticipant } from './entities/buff-participant.entity';
import { BuffTuongTacService } from './services/buff-tuong-tac.service';
import { BuffTuongTacController } from './controllers/buff-tuong-tac.controller';
import { Product } from '../catalog/entities/product.entity';
import { IdentityModule } from '../identity/identity.module';
import { PricingModule } from '../pricing/pricing.module';
import { CryptoService } from '../../common/crypto/crypto.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([BuffCampaign, BuffParticipant, Product]),
    IdentityModule,
    PricingModule,
  ],
  providers: [BuffTuongTacService, CryptoService],
  controllers: [BuffTuongTacController],
  exports: [BuffTuongTacService],
})
export class BuffTuongTacModule {}
