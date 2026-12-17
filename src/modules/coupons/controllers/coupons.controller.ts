import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { createApiResponse } from '../../../common/utils/api-response';
import { CouponsService } from '../services/coupons.service';
import {
  LinkCouponProductsDto,
  RecordCouponUsageDto,
  ValidateCouponDto,
} from '../dto/coupons.dto';

@ApiTags(SWAGGER_TAGS.COUPONS)
@Controller('v1/coupons')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class CouponsController {
  constructor(private readonly couponsService: CouponsService) {}

  @Post('validate')
  @Roles('USER', 'ADMIN')
  @ApiOperation({ summary: 'Kiểm tra tính hợp lệ của coupon' })
  async validateCoupon(
    @Body() dto: ValidateCouponDto,
    @CurrentUser('subject') accountId: string,
  ) {
    return createApiResponse(
      await this.couponsService.validateCoupon(dto, accountId),
    );
  }

  @Post('usage')
  @ApiOperation({ summary: 'Ghi nhận lượt sử dụng coupon' })
  async recordUsage(@Body() dto: RecordCouponUsageDto) {
    return createApiResponse(await this.couponsService.recordUsage(dto));
  }

  @Get('usage')
  @ApiOperation({ summary: 'Lịch sử sử dụng coupon theo account hoặc voucher' })
  async getUsageHistory(
    @Query('accountId') accountId?: string,
    @Query('voucherId') voucherId?: string,
  ) {
    if (accountId) {
      return createApiResponse(
        await this.couponsService.getUserUsageHistory(accountId),
      );
    }
    if (voucherId) {
      return createApiResponse(
        await this.couponsService.getCouponUsageHistory(voucherId),
      );
    }
    return createApiResponse([]);
  }

  @Get(':voucherId/stats')
  @ApiOperation({ summary: 'Thống kê lượt dùng coupon' })
  async getCouponStats(@Param('voucherId') voucherId: string) {
    return createApiResponse(
      await this.couponsService.getCouponStats(voucherId),
    );
  }

  @Patch(':voucherId/products')
  @ApiOperation({ summary: 'Gắn danh sách sản phẩm áp dụng coupon' })
  @ApiBody({ type: LinkCouponProductsDto })
  async linkProducts(
    @Param('voucherId') voucherId: string,
    @Body('productIds') productIds: string[],
  ) {
    await this.couponsService.linkProductsToCoupon(voucherId, productIds);
    return createApiResponse({ updated: true });
  }

  @Get(':voucherId/products')
  @ApiOperation({ summary: 'Danh sách sản phẩm áp dụng coupon' })
  async getCouponProducts(@Param('voucherId') voucherId: string) {
    return createApiResponse(
      await this.couponsService.getCouponProducts(voucherId),
    );
  }
}
