import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BuffRequest } from '../entities/buff-request.entity';
import {
  CreateBuffRequestDto,
  BuffRequestResponseDto,
} from '../dto/buff-request.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { RequestStatus } from '../enums/request-status.enum';
import { BuffTuongTacService } from '../services/buff-tuong-tac.service';
import { TangTuongTacApiService } from '../../external-integrations/services/tang-tuong-tac-api.service';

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
  async joinCampaign(
    @CurrentUser('subject') accountId: string,
    @Param('campaignId', ParseUUIDPipe) campaignId: string,
    @Body() dto: CreateBuffRequestDto,
  ): Promise<BuffRequestResponseDto> {
    this.externalApi.ensureConfigured();
    const savedRequest = await this.buffService.joinCampaign(campaignId, accountId, dto);
    return this.mapToResponseDto(savedRequest);
  }

  @Get('campaigns/:campaignId/requests')
  @UseGuards(JwtAuthGuard)
  async getCampaignRequests(
    @CurrentUser('subject') accountId: string,
    @Param('campaignId') campaignId: string,
    @Query('status') status?: RequestStatus,
  ): Promise<BuffRequestResponseDto[]> {
    const whereClause: any = {
      campaignId,
      accountId,
    };

    if (status) {
      whereClause.status = status;
    }

    const requests = await this.buffRequestRepository.find({
      where: whereClause,
      order: { joinedAt: 'DESC' },
    });

    return requests.map((req) => this.mapToResponseDto(req));
  }

  @Get('requests/:requestId')
  @UseGuards(JwtAuthGuard)
  async getRequestById(
    @CurrentUser('subject') accountId: string,
    @Param('requestId') requestId: string,
  ): Promise<BuffRequestResponseDto> {
    const buffRequest = await this.buffRequestRepository.findOne({
      where: { id: requestId, accountId },
      relations: { campaign: true },
    });

    if (!buffRequest) {
      throw new NotFoundException('Buff request not found');
    }

    return this.mapToResponseDto(buffRequest);
  }

  @Get('my-requests')
  @UseGuards(JwtAuthGuard)
  async getMyRequests(
    @CurrentUser('subject') accountId: string,
    @Query('status') status?: RequestStatus,
  ): Promise<BuffRequestResponseDto[]> {
    const whereClause: any = { accountId };

    if (status) {
      whereClause.status = status;
    }

    const requests = await this.buffRequestRepository.find({
      where: whereClause,
      relations: { campaign: true },
      order: { joinedAt: 'DESC' },
      take: 100,
    });

    return requests.map((req) => this.mapToResponseDto(req));
  }

  private mapToResponseDto(request: BuffRequest): BuffRequestResponseDto {
    return {
      id: request.id,
      campaignId: request.campaignId,
      accountId: request.accountId,
      targetAccountHash: request.targetAccountHash,
      requestedQuantity: request.requestedQuantity,
      completedQuantity: request.completedQuantity,
      failedQuantity: request.failedQuantity,
      status: request.status,
      platform: request.platform,
      externalOrderId: request.externalOrderId,
      metadata: request.metadata,
      joinedAt: request.joinedAt,
      unitPrice: request.unitPrice,
      currency: request.currency,
      orderId: request.orderId,
      cancelledAt: request.cancelledAt,
    };
  }
}
