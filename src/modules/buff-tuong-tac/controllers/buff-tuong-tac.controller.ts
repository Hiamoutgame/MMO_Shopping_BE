import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
  CreateCampaignDto,
  UpdateRequestStatusDto,
  UpdateCampaignDto,
} from '../dto/campaign.dto';
import { BuffTuongTacService } from '../services/buff-tuong-tac.service';
import { toPublicCampaign } from '../views/public-campaign.view';

@ApiTags(SWAGGER_TAGS.BUFF_TUONG_TAC)
@Controller('v1/campaigns')
export class BuffTuongTacController {
  constructor(private readonly buffTuongTacService: BuffTuongTacService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin tạo campaign' })
  async createCampaign(@Body() dto: CreateCampaignDto) {
    const campaign = await this.buffTuongTacService.createCampaign(dto);
    return createApiResponse(campaign);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách campaign' })
  async findAllCampaigns() {
    const campaigns = await this.buffTuongTacService.findPublished();
    return createApiResponse(campaigns.map(toPublicCampaign));
  }

  @Get('active')
  @ApiOperation({ summary: 'Danh sách campaign đang chạy' })
  async findActiveCampaigns() {
    const campaigns = await this.buffTuongTacService.findActive();
    return createApiResponse(campaigns.map(toPublicCampaign));
  }

  @Get('by-slug/:slug')
  @ApiOperation({ summary: 'Chi tiết campaign theo slug' })
  async findCampaignBySlug(@Param('slug') slug: string) {
    const campaign = await this.buffTuongTacService.findOnePublished({ slug });
    return createApiResponse(toPublicCampaign(campaign));
  }

  @Get('requests/me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Yêu cầu buff của tôi' })
  async listMyRequests(@CurrentUser('subject') accountId: string) {
    const requests = await this.buffTuongTacService.listMyRequests(accountId);
    return createApiResponse(requests);
  }

  @Post('requests/:requestId/cancel')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'User hủy yêu cầu đang chờ xử lý' })
  async cancelRequest(
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @CurrentUser('subject') accountId: string,
  ) {
    const request = await this.buffTuongTacService.cancelRequest(
      requestId,
      accountId,
    );
    return createApiResponse(request);
  }

  @Patch('requests/:requestId/status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin đổi trạng thái yêu cầu buff' })
  async updateRequestStatus(
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() dto: UpdateRequestStatusDto,
    @CurrentUser('subject') adminId: string,
  ) {
    const request = await this.buffTuongTacService.updateRequestStatus(
      requestId,
      adminId,
      dto,
    );
    return createApiResponse(request);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết campaign' })
  async findCampaignById(@Param('id', ParseUUIDPipe) id: string) {
    const campaign = await this.buffTuongTacService.findOnePublished({ id });
    return createApiResponse(toPublicCampaign(campaign));
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin cập nhật campaign' })
  async updateCampaign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCampaignDto,
  ) {
    const campaign = await this.buffTuongTacService.updateCampaign(id, dto);
    return createApiResponse(campaign);
  }

  @Get(':id/participants')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin xem người tham gia campaign' })
  async getCampaignParticipants(@Param('id', ParseUUIDPipe) id: string) {
    const participants =
      await this.buffTuongTacService.getCampaignParticipants(id);
    return createApiResponse(participants);
  }

  @Get(':id/progress')
  @ApiOperation({ summary: 'Tiến độ campaign' })
  async getCampaignProgress(@Param('id', ParseUUIDPipe) id: string) {
    const progress = await this.buffTuongTacService.getCampaignProgress(id);
    return createApiResponse(progress);
  }

  @Post(':id/activate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin kích hoạt campaign' })
  async activateCampaign(@Param('id', ParseUUIDPipe) id: string) {
    const campaign = await this.buffTuongTacService.activateCampaign(id);
    return createApiResponse(campaign);
  }

  @Post(':id/pause')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin tạm dừng campaign' })
  async pauseCampaign(@Param('id', ParseUUIDPipe) id: string) {
    const campaign = await this.buffTuongTacService.pauseCampaign(id);
    return createApiResponse(campaign);
  }

  @Post(':id/end')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin kết thúc campaign' })
  async endCampaign(@Param('id', ParseUUIDPipe) id: string) {
    const campaign = await this.buffTuongTacService.endCampaign(id);
    return createApiResponse(campaign);
  }

  @Post(':id/close')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin đóng campaign' })
  async closeCampaign(@Param('id', ParseUUIDPipe) id: string) {
    const campaign = await this.buffTuongTacService.closeCampaign(id);
    return createApiResponse(campaign);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin xoá mềm campaign' })
  async deleteCampaign(@Param('id', ParseUUIDPipe) id: string) {
    await this.buffTuongTacService.deleteCampaign(id);
    return createApiResponse({ id });
  }
}
