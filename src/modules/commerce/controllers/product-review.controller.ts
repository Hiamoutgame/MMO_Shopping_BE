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
import { ProductReviewService } from '../services/product-review.service';
import {
  CreateProductReviewDto,
  UpdateProductReviewDto,
  ProductReviewResponseDto,
  ProductRatingStatsDto,
} from '../dto/product-review.dto';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';

@Controller('v1/reviews')
export class ProductReviewController {
  constructor(private readonly reviewService: ProductReviewService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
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
  async updateReview(
    @CurrentUser('subject') accountId: string,
    @Param('id') reviewId: string,
    @Body() dto: UpdateProductReviewDto,
  ): Promise<ProductReviewResponseDto> {
    const review = await this.reviewService.updateReview(reviewId, accountId, dto);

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
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteReview(@CurrentUser('subject') accountId: string, @Param('id') reviewId: string): Promise<void> {
    await this.reviewService.deleteReview(reviewId, accountId);
  }

  @Get('inventory-item/:inventoryItemId')
  async getReviewsByInventoryItem(
    @Param('inventoryItemId') inventoryItemId: string,
  ): Promise<ProductReviewResponseDto[]> {
    const reviews = await this.reviewService.getReviewsByInventoryItem(
      inventoryItemId,
    );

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
  async getRatingStats(
    @Param('inventoryItemId') inventoryItemId: string,
  ): Promise<ProductRatingStatsDto> {
    return this.reviewService.getRatingStats(inventoryItemId);
  }
}
