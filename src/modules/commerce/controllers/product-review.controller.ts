import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { ProductReviewService } from '../services/product-review.service';
import {
  CreateProductReviewDto,
  UpdateProductReviewDto,
  ProductReviewResponseDto,
  ProductRatingStatsDto,
} from '../dto/product-review.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';

@ApiTags(SWAGGER_TAGS.COMMERCE)
@Controller('v1/reviews')
export class ProductReviewController {
  constructor(private readonly reviewService: ProductReviewService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Tạo đánh giá cho đơn hàng đã mua' })
  @ApiResponse({ status: 201, type: ProductReviewResponseDto })
  async createReview(
    @CurrentUser('subject') accountId: string,
    @Body() dto: CreateProductReviewDto,
  ): Promise<ProductReviewResponseDto> {
    const review = await this.reviewService.createReview(accountId, dto);

    return {
      id: review.id,
      orderItemId: review.orderItemId,
      inventoryItemId: review.inventoryItemId,
      accountId: review.accountId,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
    };
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cập nhật đánh giá của tôi' })
  @ApiResponse({ status: 200, type: ProductReviewResponseDto })
  async updateReview(
    @CurrentUser('subject') accountId: string,
    @Param('id') reviewId: string,
    @Body() dto: UpdateProductReviewDto,
  ): Promise<ProductReviewResponseDto> {
    const review = await this.reviewService.updateReview(
      reviewId,
      accountId,
      dto,
    );

    return {
      id: review.id,
      orderItemId: review.orderItemId,
      inventoryItemId: review.inventoryItemId,
      accountId: review.accountId,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
    };
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Xóa đánh giá của tôi' })
  async deleteReview(
    @CurrentUser('subject') accountId: string,
    @Param('id') reviewId: string,
  ): Promise<void> {
    await this.reviewService.deleteReview(reviewId, accountId);
  }

  @Get('inventory-item/:inventoryItemId')
  @ApiOperation({ summary: 'Danh sách đánh giá theo inventory item' })
  @ApiResponse({ status: 200, type: [ProductReviewResponseDto] })
  async getReviewsByInventoryItem(
    @Param('inventoryItemId') inventoryItemId: string,
  ): Promise<ProductReviewResponseDto[]> {
    const reviews =
      await this.reviewService.getReviewsByInventoryItem(inventoryItemId);

    return reviews.map((review) => ({
      id: review.id,
      orderItemId: review.orderItemId,
      inventoryItemId: review.inventoryItemId,
      accountId: review.accountId,
      rating: review.rating,
      comment: review.comment,
      createdAt: review.createdAt,
      updatedAt: review.updatedAt,
    }));
  }

  @Get('inventory-item/:inventoryItemId/stats')
  @ApiOperation({ summary: 'Thống kê điểm đánh giá theo inventory item' })
  @ApiResponse({ status: 200, type: ProductRatingStatsDto })
  async getRatingStats(
    @Param('inventoryItemId') inventoryItemId: string,
  ): Promise<ProductRatingStatsDto> {
    return this.reviewService.getRatingStats(inventoryItemId);
  }
}
