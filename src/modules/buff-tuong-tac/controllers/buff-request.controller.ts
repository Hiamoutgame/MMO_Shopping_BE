import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseEnumPipe,
  ParseUUIDPipe,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BuffRequest } from '../entities/buff-request.entity';
import {
  CreateBuffRequestDto,
  BuffRequestResponseDto,
} from '../dto/buff-request.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { createApiResponse } from '../../../common/utils/api-response';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { RequestStatus } from '../enums/request-status.enum';
import { BuffTuongTacService } from '../services/buff-tuong-tac.service';
import { TangTuongTacApiService } from '../../external-integrations/services/tang-tuong-tac-api.service';

@ApiTags(SWAGGER_TAGS.BUFF_TUONG_TAC)
@ApiBearerAuth()
@Controller('v1/buff-tuong-tac')
export class BuffRequestController {
  constructor(
    @InjectRepository(BuffRequest)
    private readonly buffRequestRepository: Repository<BuffRequest>,
    private readonly buffService: BuffTuongTacService,
    private readonly externalApi: TangTuongTacApiService,
  ) {}

  @Post('campaigns/:campaignId/requests')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Tạo yêu cầu buff tương tác cho campaign' })
  @ApiResponse({ status: 201, type: BuffRequestResponseDto })
  async joinCampaign(
    @CurrentUser('subject') accountId: string,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Body() dto: CreateBuffRequestDto,
  ) {
    this.externalApi.ensureConfigured();
    const savedRequest = await this.buffService.joinCampaign(
      campaignId,
      accountId,
      dto,
    );
    return createApiResponse(this.buffService.toRequestView(savedRequest));
  }

  @Get('campaigns/:campaignId/requests')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Danh sách yêu cầu buff của tôi theo campaign' })
  @ApiResponse({ status: 200, type: [BuffRequestResponseDto] })
  async getCampaignRequests(
    @CurrentUser('subject') accountId: string,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Query('status', new ParseEnumPipe(RequestStatus, { optional: true }))
    status?: RequestStatus,
  ) {
    const requests = await this.buffRequestRepository.find({
      where: { campaignId, accountId, ...(status ? { status } : {}) },
      order: { joinedAt: 'DESC' },
      take: 100,
    });

    return createApiResponse(
      requests.map((req) => this.buffService.toRequestView(req)),
    );
  }

  @Get('requests/:requestId')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Chi tiết một yêu cầu buff của tôi' })
  @ApiResponse({ status: 200, type: BuffRequestResponseDto })
  async getRequestById(
    @CurrentUser('subject') accountId: string,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ) {
    const buffRequest = await this.buffRequestRepository.findOne({
      where: { id: requestId, accountId },
    });

    if (!buffRequest) {
      throw new NotFoundException('Buff request not found');
    }

    return createApiResponse(this.buffService.toRequestView(buffRequest));
  }

  @Get('my-requests')
  @UseGuards(JwtAuthGuard)
  @ApiOperation({ summary: 'Danh sách tất cả yêu cầu buff của tôi' })
  @ApiResponse({ status: 200, type: [BuffRequestResponseDto] })
  async getMyRequests(
    @CurrentUser('subject') accountId: string,
    @Query('status', new ParseEnumPipe(RequestStatus, { optional: true }))
    status?: RequestStatus,
  ) {
    const requests = await this.buffRequestRepository.find({
      where: { accountId, ...(status ? { status } : {}) },
      order: { joinedAt: 'DESC' },
      take: 100,
    });

    return createApiResponse(
      requests.map((req) => this.buffService.toRequestView(req)),
    );
  }
}
