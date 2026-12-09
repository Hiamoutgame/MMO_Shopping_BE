import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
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
  CreateTicketDto,
  CreateTicketMessageDto,
  CreateWarrantyClaimDto,
  QueryTicketMessagesDto,
  QueryTicketsDto,
  QueryWarrantyClaimsDto,
  UpdateTicketStatusDto,
  UpdateWarrantyClaimDto,
} from '../dto/support.dto';
import { SupportService } from '../services/support.service';

@ApiTags(SWAGGER_TAGS.SUPPORT)
@Controller('v1/tickets')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('USER', 'ADMIN')
@ApiBearerAuth()
export class TicketsController {
  constructor(private readonly supportService: SupportService) {}

  @Get()
  @ApiOperation({ summary: 'User list own support tickets' })
  async findAll(
    @CurrentUser('subject') accountId: string,
    @Query() query: QueryTicketsDto,
  ) {
    return createApiResponse(
      await this.supportService.listUserTickets(accountId, query),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'User create support ticket' })
  async create(
    @CurrentUser('subject') accountId: string,
    @Body() dto: CreateTicketDto,
  ) {
    return createApiResponse(
      await this.supportService.createTicket(accountId, dto),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'User get own support ticket detail' })
  async findOne(
    @CurrentUser('subject') accountId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return createApiResponse(
      await this.supportService.getUserTicket(accountId, id),
    );
  }

  @Get(':id/messages')
  @ApiOperation({ summary: 'User poll support ticket messages' })
  async pollMessages(
    @CurrentUser('subject') accountId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: QueryTicketMessagesDto,
  ) {
    return createApiResponse(
      await this.supportService.pollTicketMessages(accountId, id, query),
    );
  }

  @Post(':id/messages')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'User post message to support ticket' })
  async addMessage(
    @CurrentUser('subject') accountId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateTicketMessageDto,
  ) {
    return createApiResponse(
      await this.supportService.addUserMessage(accountId, id, dto),
    );
  }
}

@ApiTags(SWAGGER_TAGS.ADMIN_SUPPORT)
@Controller('v1/admin/tickets')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminTicketsController {
  constructor(private readonly supportService: SupportService) {}

  @Get()
  @ApiOperation({ summary: 'Admin list all support tickets' })
  async findAll(@Query() query: QueryTicketsDto) {
    return createApiResponse(await this.supportService.listAdminTickets(query));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Admin get support ticket detail' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return createApiResponse(await this.supportService.getAdminTicket(id));
  }

  @Post(':id/reply')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Admin reply to support ticket' })
  async reply(
    @CurrentUser('subject') adminAccountId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateTicketMessageDto,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.supportService.replyTicket(adminAccountId, id, dto, ipAddress),
    );
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Admin update support ticket status' })
  async updateStatus(
    @CurrentUser('subject') adminAccountId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTicketStatusDto,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.supportService.updateTicketStatus(
        adminAccountId,
        id,
        dto,
        ipAddress,
      ),
    );
  }
}

@ApiTags(SWAGGER_TAGS.SUPPORT)
@Controller('v1/warranty-claims')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('USER', 'ADMIN')
@ApiBearerAuth()
export class WarrantyClaimsController {
  constructor(private readonly supportService: SupportService) {}

  @Get()
  @ApiOperation({ summary: 'User list own warranty claims' })
  async findAll(
    @CurrentUser('subject') accountId: string,
    @Query() query: QueryWarrantyClaimsDto,
  ) {
    return createApiResponse(
      await this.supportService.listUserWarrantyClaims(accountId, query),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'User create warranty claim' })
  async create(
    @CurrentUser('subject') accountId: string,
    @Body() dto: CreateWarrantyClaimDto,
  ) {
    return createApiResponse(
      await this.supportService.createWarrantyClaim(accountId, dto),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'User get own warranty claim detail' })
  async findOne(
    @CurrentUser('subject') accountId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return createApiResponse(
      await this.supportService.getUserWarrantyClaim(accountId, id),
    );
  }
}

@ApiTags(SWAGGER_TAGS.ADMIN_SUPPORT)
@Controller('v1/admin/warranty-claims')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminWarrantyClaimsController {
  constructor(private readonly supportService: SupportService) {}

  @Get()
  @ApiOperation({ summary: 'Admin list all warranty claims' })
  async findAll(@Query() query: QueryWarrantyClaimsDto) {
    return createApiResponse(
      await this.supportService.listAdminWarrantyClaims(query),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Admin get warranty claim detail' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return createApiResponse(
      await this.supportService.getAdminWarrantyClaim(id),
    );
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Admin resolve warranty claim' })
  async resolve(
    @CurrentUser('subject') adminAccountId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateWarrantyClaimDto,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.supportService.resolveWarrantyClaim(
        adminAccountId,
        id,
        dto,
        ipAddress,
      ),
    );
  }
}
