import {
  Body,
  Controller,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { createApiResponse } from '../../../common/utils/api-response';
import {
  QueryAdminPartnerReportDto,
  QueryAdminPartnersDto,
  UpdatePartnerAccessDto,
} from '../dto/partner-access.dto';
import {
  QueryAdminPartnerKeysDto,
  QueryAdminPartnerLogsDto,
  RevokePartnerApiKeyDto,
} from '../dto/partner-api-key.dto';
import { PartnerAccessService } from '../services/partner-access.service';

@ApiTags(SWAGGER_TAGS.ADMIN_PARTNER)
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@Controller('v1/admin/partners')
export class AdminPartnerController {
  constructor(private readonly partnerAccessService: PartnerAccessService) {}

  @Get()
  @ApiOperation({ summary: 'List partner accounts and access policies' })
  async listPartners(@Query() query: QueryAdminPartnersDto) {
    return createApiResponse(
      await this.partnerAccessService.listPartners(query),
    );
  }

  @Get('keys')
  @ApiOperation({ summary: 'List all partner API keys' })
  async listKeys(@Query() query: QueryAdminPartnerKeysDto) {
    return createApiResponse(await this.partnerAccessService.listKeys(query));
  }

  @Post('keys/:id/revoke')
  @ApiOperation({ summary: 'Revoke a partner API key' })
  async revokeKey(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: RevokePartnerApiKeyDto,
    @CurrentUser('subject') adminAccountId: string,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.partnerAccessService.revokeKey(
        id,
        dto,
        adminAccountId,
        ipAddress,
      ),
    );
  }

  @Get('logs')
  @ApiOperation({ summary: 'List partner API request logs' })
  async listLogs(@Query() query: QueryAdminPartnerLogsDto) {
    return createApiResponse(await this.partnerAccessService.listLogs(query));
  }

  @Get('report')
  @ApiOperation({ summary: 'Partner API revenue and refund report' })
  async getReport(@Query() query: QueryAdminPartnerReportDto) {
    return createApiResponse(await this.partnerAccessService.getReport(query));
  }

  @Put(':accountId/access')
  @ApiOperation({ summary: 'Grant or update partner API access for a USER' })
  async updateAccess(
    @Param('accountId', new ParseUUIDPipe()) accountId: string,
    @Body() dto: UpdatePartnerAccessDto,
    @CurrentUser('subject') adminAccountId: string,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.partnerAccessService.updateAccess(
        accountId,
        dto,
        adminAccountId,
        ipAddress,
      ),
    );
  }
}
