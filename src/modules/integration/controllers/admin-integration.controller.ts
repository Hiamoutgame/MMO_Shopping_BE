import {
  Body,
  Controller,
  Delete,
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
  CreateIntegrationEndpointDto,
  QueryIntegrationEndpointsDto,
  RotateCredentialsDto,
  TestIntegrationEndpointDto,
  UpdateIntegrationEndpointDto,
} from '../dto/integration-endpoint.dto';
import { IntegrationService } from '../services/integration.service';

@ApiTags(SWAGGER_TAGS.ADMIN_INTEGRATION)
@Controller('v1/admin/integration-endpoints')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminIntegrationController {
  constructor(private readonly integrationService: IntegrationService) {}

  @Get()
  @ApiOperation({ summary: 'Admin list integration endpoints' })
  async findAll(@Query() query: QueryIntegrationEndpointsDto) {
    return createApiResponse(await this.integrationService.findAll(query));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Admin create integration endpoint' })
  async create(
    @CurrentUser('subject') adminAccountId: string,
    @Body() dto: CreateIntegrationEndpointDto,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.integrationService.create(adminAccountId, dto, ipAddress),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Admin get integration endpoint detail' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return createApiResponse(await this.integrationService.findOne(id));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Admin update integration endpoint' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('subject') adminAccountId: string,
    @Body() dto: UpdateIntegrationEndpointDto,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.integrationService.update(id, adminAccountId, dto, ipAddress),
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Admin soft-delete integration endpoint' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('subject') adminAccountId: string,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.integrationService.softDelete(id, adminAccountId, ipAddress),
    );
  }

  @Post(':id/rotate-credentials')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Admin rotate integration endpoint credentials' })
  async rotateCredentials(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('subject') adminAccountId: string,
    @Body() dto: RotateCredentialsDto,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.integrationService.rotateCredentials(
        id,
        adminAccountId,
        dto,
        ipAddress,
      ),
    );
  }

  @Post(':id/test')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Admin test integration endpoint connection' })
  async testConnection(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('subject') adminAccountId: string,
    @Body() dto: TestIntegrationEndpointDto,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.integrationService.testConnection(
        id,
        adminAccountId,
        dto,
        ipAddress,
      ),
    );
  }
}
