import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  Patch,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { AnalyticsService } from '../services/analytics.service';
import {
  CompleteCampaignDto,
  CreateProfitRecordDto,
  CreateTestCampaignDto,
  RecordCampaignSalesDto,
  UpdateTestCampaignDto,
} from '../dto/analytics.dto';
import { ProfitRecord } from '../entities/profit-record.entity';
import { ProductTestCampaign } from '../entities/product-test-campaign.entity';

@ApiTags(SWAGGER_TAGS.ADMIN_ANALYTICS)
@Controller('v1/analytics')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Post('profit-records')
  @ApiOperation({ summary: '[Admin] Tạo bản ghi lợi nhuận' })
  async createProfitRecord(
    @Body() dto: CreateProfitRecordDto,
  ): Promise<ProfitRecord> {
    return this.analyticsService.createProfitRecord(dto);
  }

  @Get('profit-records')
  @ApiOperation({ summary: '[Admin] Danh sách bản ghi lợi nhuận' })
  async findAllProfitRecords(
    @Query('productId') productId?: string,
    @Query('seasonId') seasonId?: string,
    @Query('sellerId') sellerId?: string,
  ): Promise<ProfitRecord[]> {
    if (productId) {
      return this.analyticsService.findProfitRecordsByProduct(productId);
    }
    if (seasonId) {
      return this.analyticsService.findProfitRecordsBySeason(seasonId);
    }
    if (sellerId) {
      return this.analyticsService.findProfitRecordsBySeller(sellerId);
    }
    return this.analyticsService.findAllProfitRecords();
  }

  @Get('profit-summary')
  @ApiOperation({ summary: '[Admin] Tổng hợp lợi nhuận theo khoảng thời gian' })
  async getProfitSummary(
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    const start = startDate ? new Date(startDate) : undefined;
    const end = endDate ? new Date(endDate) : undefined;
    return this.analyticsService.getProfitSummary(start, end);
  }

  @Post('test-campaigns')
  @ApiOperation({ summary: '[Admin] Tạo chiến dịch test sản phẩm' })
  async createTestCampaign(
    @Body() dto: CreateTestCampaignDto,
  ): Promise<ProductTestCampaign> {
    return this.analyticsService.createTestCampaign(dto);
  }

  @Get('test-campaigns')
  @ApiOperation({ summary: '[Admin] Danh sách chiến dịch test sản phẩm' })
  async findAllTestCampaigns(
    @Query('productId') productId?: string,
  ): Promise<ProductTestCampaign[]> {
    if (productId) {
      return this.analyticsService.findTestCampaignsByProduct(productId);
    }
    return this.analyticsService.findAllTestCampaigns();
  }

  @Get('test-campaigns/:id')
  @ApiOperation({ summary: '[Admin] Chi tiết chiến dịch test sản phẩm' })
  async findTestCampaignById(
    @Param('id') id: string,
  ): Promise<ProductTestCampaign> {
    return this.analyticsService.findTestCampaignById(id);
  }

  @Patch('test-campaigns/:id')
  @ApiOperation({ summary: '[Admin] Cập nhật chiến dịch test sản phẩm' })
  async updateTestCampaign(
    @Param('id') id: string,
    @Body() dto: UpdateTestCampaignDto,
  ): Promise<ProductTestCampaign> {
    return this.analyticsService.updateTestCampaign(id, dto);
  }

  @Post('test-campaigns/:id/sales')
  @ApiOperation({ summary: '[Admin] Ghi nhận doanh số chiến dịch test' })
  async recordTestCampaignSale(
    @Param('id') id: string,
    @Body() body: RecordCampaignSalesDto,
  ): Promise<ProductTestCampaign> {
    return this.analyticsService.recordTestCampaignSale(
      id,
      body.quantity,
      body.salePrice,
    );
  }

  @Get('test-campaigns/:id/evaluation')
  @ApiOperation({ summary: '[Admin] Đánh giá hiệu quả chiến dịch test' })
  async evaluateTestCampaign(@Param('id') id: string) {
    return this.analyticsService.evaluateTestCampaign(id);
  }

  @Post('test-campaigns/:id/mark-success')
  @ApiOperation({ summary: '[Admin] Đánh dấu chiến dịch test thành công' })
  @ApiBody({ type: CompleteCampaignDto })
  async markTestCampaignSuccess(
    @Param('id') id: string,
    @Body('conclusions') conclusions?: string,
  ): Promise<ProductTestCampaign> {
    return this.analyticsService.markTestCampaignSuccess(id, conclusions);
  }

  @Post('test-campaigns/:id/mark-failed')
  @ApiOperation({ summary: '[Admin] Đánh dấu chiến dịch test thất bại' })
  @ApiBody({ type: CompleteCampaignDto })
  async markTestCampaignFailed(
    @Param('id') id: string,
    @Body('conclusions') conclusions?: string,
  ): Promise<ProductTestCampaign> {
    return this.analyticsService.markTestCampaignFailed(id, conclusions);
  }

  @Post('test-campaigns/:id/mark-scale')
  @ApiOperation({ summary: '[Admin] Đánh dấu chiến dịch test sẵn sàng scale' })
  @ApiBody({ type: CompleteCampaignDto })
  async markTestCampaignScale(
    @Param('id') id: string,
    @Body('conclusions') conclusions?: string,
  ): Promise<ProductTestCampaign> {
    return this.analyticsService.markTestCampaignScale(id, conclusions);
  }

  @Delete('test-campaigns/:id')
  @ApiOperation({ summary: '[Admin] Xóa chiến dịch test' })
  async deleteTestCampaign(@Param('id') id: string): Promise<void> {
    return this.analyticsService.deleteTestCampaign(id);
  }
}
