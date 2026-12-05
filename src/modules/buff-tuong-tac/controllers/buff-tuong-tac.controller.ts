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
import { createApiResponse } from '../../../common/utils/api-response';
import {
  CreateCampaignDto,
  JoinCampaignDto,
  UpdateCampaignDto,
  UpdateRequestStatusDto,
} from '../dto/campaign.dto';
import { BuffTuongTacService } from '../services/buff-tuong-tac.service';

@ApiTags('Buff Tuong Tac')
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
    const campaigns = await this.buffTuongTacService.findAll();
    return createApiResponse(campaigns);
  }

  @Get('active')
  @ApiOperation({ summary: 'Danh sách campaign đang chạy' })
  async findActiveCampaigns() {
    const campaigns = await this.buffTuongTacService.findActive();
    return createApiResponse(campaigns);
  }

  @Get('by-slug/:slug')
  @ApiOperation({ summary: 'Chi tiết campaign theo slug' })
  async findCampaignBySlug(@Param('slug') slug: string) {
    const campaign = await this.buffTuongTacService.findBySlug(slug);
    return createApiResponse(campaign);
  }

  @Get('requests/me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Yêu cầu tiếp sức của tôi' })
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
  @ApiOperation({ summary: 'Admin đổi trạng thái yêu cầu tiếp sức' })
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
    const campaign = await this.buffTuongTacService.findById(id);
    return createApiResponse(campaign);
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

  @Post(':id/join')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'User tham gia campaign' })
  async joinCampaign(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: JoinCampaignDto,
    @CurrentUser('subject') accountId: string,
  ) {
    const participant = await this.buffTuongTacService.joinCampaign(
      id,
      accountId,
      dto,
    );
    return createApiResponse(participant);
  }

  @Get(':id/participants')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Admin xem người tham gia campaign' })
  async getCampaignParticipants(@Param('id', ParseUUIDPipe) id: string) {
    const participants = await this.buffTuongTacService.getCampaignParticipants(id);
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
