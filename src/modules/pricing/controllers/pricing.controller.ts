import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { CalculatePriceDto } from '../../../common/dto/buff-tuong-tac.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { createApiResponse } from '../../../common/utils/api-response';
import { PriceEngineService } from '../services/price-engine.service';

@ApiTags(SWAGGER_TAGS.PRICING)
@Controller('v1/pricing')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PricingController {
  constructor(private readonly priceEngineService: PriceEngineService) {}

  @Post('calculate')
  @ApiOperation({
    summary: 'Tính giá sản phẩm theo số lượng, mùa, gói và mã giảm giá',
  })
  async calculatePrice(
    @Body() params: CalculatePriceDto,
    @CurrentUser('subject') accountId: string,
  ) {
    // Ignore accountId supplied by older clients; identity comes from the session.
    // breakdown và priceFloor lộ giá bán tối thiểu và luật giá nội bộ.
    const { basePrice, finalPrice, totalDiscount, discountPercentage } =
      await this.priceEngineService.calculatePrice({
        ...params,
        accountId,
      });
    return createApiResponse({
      basePrice,
      finalPrice,
      totalDiscount,
      discountPercentage,
    });
  }
}
