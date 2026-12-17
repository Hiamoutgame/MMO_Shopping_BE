import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { createApiResponse } from '../../../common/utils/api-response';
import { AnalyticsService } from '../services/analytics.service';
import { CreateProfitRecordDto } from '../dto/analytics.dto';

@ApiTags(SWAGGER_TAGS.ADMIN_ANALYTICS)
@Controller('v1/analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Post('profit-records')
  @ApiOperation({ summary: '[Admin] Tạo bản ghi lợi nhuận' })
  async createProfitRecord(@Body() dto: CreateProfitRecordDto) {
    return createApiResponse(
      await this.analyticsService.createProfitRecord(dto),
    );
  }

  @Get('profit-records')
  @ApiOperation({ summary: '[Admin] Danh sách bản ghi lợi nhuận' })
  async findAllProfitRecords(
    @Query('productId') productId?: string,
    @Query('sellerId') sellerId?: string,
  ) {
    if (productId) {
      return createApiResponse(
        await this.analyticsService.findProfitRecordsByProduct(productId),
      );
    }
    if (sellerId) {
      return createApiResponse(
        await this.analyticsService.findProfitRecordsBySeller(sellerId),
      );
    }
    return createApiResponse(
      await this.analyticsService.findAllProfitRecords(),
    );
  }

  @Get('profit-summary')
  @ApiOperation({ summary: '[Admin] Tổng hợp lợi nhuận theo khoảng thời gian' })
  async getProfitSummary(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;
    return createApiResponse(
      await this.analyticsService.getProfitSummary(start, end),
    );
  }
}
