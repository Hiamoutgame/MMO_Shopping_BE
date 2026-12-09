import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { createApiResponse } from '../../../common/utils/api-response';
import {
  CreateSupportCodeRequestDto,
  QuerySupportCodeRequestsDto,
  ToolCallbackDto,
} from '../dto/automation.dto';
import { AutomationService } from '../services/automation.service';

@ApiTags(SWAGGER_TAGS.AUTOMATION)
@Controller('v1/support-code-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('USER', 'ADMIN')
@ApiBearerAuth()
export class SupportCodeRequestsController {
  constructor(private readonly automationService: AutomationService) {}

  @Get()
  @ApiOperation({ summary: 'User list own support code requests' })
  async findAll(
    @CurrentUser('subject') accountId: string,
    @Query() query: QuerySupportCodeRequestsDto,
  ) {
    return createApiResponse(
      await this.automationService.listUserRequests(accountId, query),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'User create support code request' })
  async create(
    @CurrentUser('subject') accountId: string,
    @Body() dto: CreateSupportCodeRequestDto,
  ) {
    return createApiResponse(
      await this.automationService.createRequest(accountId, dto),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'User get own support code request detail' })
  async findOne(
    @CurrentUser('subject') accountId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return createApiResponse(
      await this.automationService.getUserRequest(accountId, id),
    );
  }

  @Post(':id/pay')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'User pay support code request with wallet' })
  async pay(
    @CurrentUser('subject') accountId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return createApiResponse(
      await this.automationService.payRequest(accountId, id, idempotencyKey),
    );
  }
}

@ApiTags(SWAGGER_TAGS.ADMIN_AUTOMATION)
@Controller('v1/admin/support-code-requests')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminSupportCodeRequestsController {
  constructor(private readonly automationService: AutomationService) {}

  @Get()
  @ApiOperation({ summary: 'Admin list all support code requests' })
  async findAll(@Query() query: QuerySupportCodeRequestsDto) {
    return createApiResponse(
      await this.automationService.listAdminRequests(query),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Admin get support code request detail' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return createApiResponse(await this.automationService.getAdminRequest(id));
  }

  @Post(':id/retry')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Admin retry failed support code dispatches' })
  async retry(
    @CurrentUser('subject') adminAccountId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.automationService.retryRequest(adminAccountId, id, ipAddress),
    );
  }
}

@ApiTags(SWAGGER_TAGS.AUTOMATION)
@Controller('v1/callbacks/tools')
export class ToolCallbacksController {
  constructor(private readonly automationService: AutomationService) {}

  @Post(':endpointCode')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Receive signed callback from tool endpoint' })
  async handleCallback(
    @Param('endpointCode') endpointCode: string,
    @Body() dto: ToolCallbackDto,
    @Req() req: Request & { rawBody?: Buffer },
    @Headers('x-timestamp') timestampHeader?: string,
    @Headers('x-signature') signatureHeader?: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    const rawBody = req.rawBody ?? JSON.stringify(dto);
    return createApiResponse(
      await this.automationService.handleToolCallback(
        endpointCode,
        dto,
        rawBody,
        timestampHeader,
        signatureHeader,
        idempotencyKey,
      ),
    );
  }
}
