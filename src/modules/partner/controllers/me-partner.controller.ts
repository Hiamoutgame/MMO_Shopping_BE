import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { createApiResponse } from '../../../common/utils/api-response';
import { UpdateIpWhitelistDto } from '../dto/partner-access.dto';
import {
  CreatePartnerApiKeyDto,
  QueryPartnerLogsDto,
} from '../dto/partner-api-key.dto';
import { QueryPartnerOrdersDto } from '../dto/partner-commerce.dto';
import { PartnerApiKeyService } from '../services/partner-api-key.service';

@ApiTags(SWAGGER_TAGS.PARTNER)
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('v1/me')
export class MePartnerController {
  constructor(private readonly partnerApiKeyService: PartnerApiKeyService) {}

  @Get('partner/access')
  @ApiOperation({ summary: 'Get current user partner API access status' })
  async getMyAccess(@CurrentUser('subject') accountId: string) {
    return createApiResponse(
      await this.partnerApiKeyService.getMyAccess(accountId),
    );
  }

  @Patch('partner/ip-whitelist')
  @ApiOperation({ summary: 'Update partner API IP whitelist for current user' })
  async updateMyIpWhitelist(
    @CurrentUser('subject') accountId: string,
    @Body() dto: UpdateIpWhitelistDto,
  ) {
    return createApiResponse(
      await this.partnerApiKeyService.updateMyIpWhitelist(accountId, dto),
    );
  }

  @Get('api-keys')
  @ApiOperation({ summary: 'List current user partner API keys' })
  async listMyKeys(@CurrentUser('subject') accountId: string) {
    return createApiResponse(
      await this.partnerApiKeyService.listMyKeys(accountId),
    );
  }

  @Post('api-keys')
  @ApiOperation({ summary: 'Create a partner API key (plaintext shown once)' })
  async createMyKey(
    @CurrentUser('subject') accountId: string,
    @Body() dto: CreatePartnerApiKeyDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    return createApiResponse(
      await this.partnerApiKeyService.createMyKey(accountId, dto),
    );
  }

  @Post('api-keys/:id/rotate')
  @ApiOperation({
    summary: 'Rotate a partner API key (revokes old key, returns new once)',
  })
  async rotateMyKey(
    @CurrentUser('subject') accountId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    return createApiResponse(
      await this.partnerApiKeyService.rotateMyKey(accountId, id),
    );
  }

  @Delete('api-keys/:id')
  @ApiOperation({ summary: 'Revoke a partner API key owned by current user' })
  async revokeMyKey(
    @CurrentUser('subject') accountId: string,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return createApiResponse(
      await this.partnerApiKeyService.revokeMyKey(accountId, id),
    );
  }

  @Get('partner/orders')
  @ApiOperation({ summary: 'List orders placed via partner API keys' })
  async listMyOrders(
    @CurrentUser('subject') accountId: string,
    @Query() query: QueryPartnerOrdersDto,
  ) {
    return createApiResponse(
      await this.partnerApiKeyService.listMyOrders(accountId, query),
    );
  }

  @Get('partner/logs')
  @ApiOperation({ summary: 'List partner API request logs for current user' })
  async listMyLogs(
    @CurrentUser('subject') accountId: string,
    @Query() query: QueryPartnerLogsDto,
  ) {
    return createApiResponse(
      await this.partnerApiKeyService.listMyLogs(accountId, query),
    );
  }
}
