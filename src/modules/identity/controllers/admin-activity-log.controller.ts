import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { createApiResponse } from '../../../common/utils/api-response';
import { QueryActivityLogDto } from '../dto/query-activity-log.dto';
import { ActivityLogService } from '../services/activity-log.service';

@ApiTags(SWAGGER_TAGS.ADMIN_IDENTITY)
@Controller('v1/admin/activity-logs')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminActivityLogController {
  constructor(private readonly activityLogService: ActivityLogService) {}

  @Get()
  @ApiOperation({ summary: 'Admin list user activity logs' })
  async list(@Query() query: QueryActivityLogDto) {
    return createApiResponse(await this.activityLogService.list(query));
  }
}
