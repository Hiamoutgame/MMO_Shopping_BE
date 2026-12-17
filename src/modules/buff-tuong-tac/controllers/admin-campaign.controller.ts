import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { createApiResponse } from '../../../common/utils/api-response';
import { BuffTuongTacService } from '../services/buff-tuong-tac.service';
import { BuffPricingSettingsDto } from '../dto/pricing-settings.dto';
import { toAdminCampaign } from '../views/admin-campaign.view';

@ApiTags(SWAGGER_TAGS.BUFF_TUONG_TAC)
@ApiBearerAuth()
@Controller('v1/admin/campaigns')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class AdminCampaignController {
  constructor(private readonly buffTuongTacService: BuffTuongTacService) {}

  @Get()
  @ApiOperation({ summary: 'Admin xem toàn bộ campaign, gồm bản nháp' })
  async findAll() {
    const campaigns = await this.buffTuongTacService.findAll();
    return createApiResponse(campaigns.map(toAdminCampaign));
  }

  @Get('pricing-settings')
  @ApiOperation({ summary: 'Tỷ giá USD và % hoa hồng dùng để tính giá bán' })
  async getPricingSettings() {
    return createApiResponse(
      await this.buffTuongTacService.getPricingSettings(),
    );
  }

  @Patch('pricing-settings')
  @ApiOperation({ summary: 'Lưu tỷ giá, hoa hồng và tính lại giá mọi gói' })
  async updatePricingSettings(@Body() dto: BuffPricingSettingsDto) {
    return createApiResponse(
      await this.buffTuongTacService.updatePricingSettings(dto),
    );
  }

  @Get('provider-services')
  @ApiOperation({ summary: 'Dịch vụ nhà cung cấp mà hệ thống đặt đơn được' })
  async listProviderServices() {
    return createApiResponse(
      await this.buffTuongTacService.listProviderServices(),
    );
  }
}
