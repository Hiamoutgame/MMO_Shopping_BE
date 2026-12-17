import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { TangTuongTacApiService } from './services/tang-tuong-tac-api.service';

@Module({
  imports: [HttpModule, ConfigModule],
  providers: [TangTuongTacApiService],
  exports: [TangTuongTacApiService],
})
export class ExternalIntegrationsModule {}
