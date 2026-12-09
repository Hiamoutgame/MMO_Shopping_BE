import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IdentityModule } from '../identity/identity.module';
import { SystemModule } from '../system/system.module';
import {
  AdminTicketsController,
  AdminWarrantyClaimsController,
  TicketsController,
  WarrantyClaimsController,
} from './controllers/support.controller';
import { SupportMessage } from './entities/support-message.entity';
import { SupportTicket } from './entities/support-ticket.entity';
import { WarrantyClaim } from './entities/warranty-claim.entity';
import { SupportService } from './services/support.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([SupportTicket, SupportMessage, WarrantyClaim]),
    IdentityModule,
    SystemModule,
  ],
  controllers: [
    TicketsController,
    AdminTicketsController,
    WarrantyClaimsController,
    AdminWarrantyClaimsController,
  ],
  providers: [SupportService],
  exports: [TypeOrmModule, SupportService],
})
export class SupportModule {}
