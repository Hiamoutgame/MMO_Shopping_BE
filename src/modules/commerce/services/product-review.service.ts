import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ProductReview } from '../entities/product-review.entity';
import { OrderItem } from '../entities/order-item.entity';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import {
  CreateProductReviewDto,
  UpdateProductReviewDto,
  ProductRatingStatsDto,
} from '../dto/product-review.dto';

@Injectable()
export class ProductReviewService {
  private readonly logger = new Logger(ProductReviewService.name);

  constructor(
    @InjectRepository(ProductReview)
    private readonly reviewRepository: Repository<ProductReview>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepository: Repository<OrderItem>,
  ) {}

  async createReview(
    accountId: string,
    dto: CreateProductReviewDto,
  ): Promise<ProductReview> {
    this.logger.log(`Creating review for order item ${dto.orderItemId}`);

    const orderItem = await this.orderItemRepository.findOne({
      where: { id: dto.orderItemId },
      relations: { order: true },
    });

    if (!orderItem) {
      throw new NotFoundException('Order item not found');
    }

    if (orderItem.order.accountId !== accountId) {
      throw new ForbiddenException('You can only review your own purchases');
    }

    const existingReview = await this.reviewRepository.findOne({
      where: { orderItemId: dto.orderItemId },
    });

    if (existingReview) {
      throw new ConflictException('Review already exists for this order item');
    }

    const inventoryItem = await this.orderItemRepository.manager
      .getRepository(InventoryItem)
      .findOne({
        where: { orderItemId: orderItem.id },
        order: { soldAt: 'ASC' },
      });
    if (!inventoryItem) {
      throw new BadRequestException(
        'Order item has no delivered inventory to review',
      );
    }

    const review = this.reviewRepository.create({
      orderItemId: dto.orderItemId,
      inventoryItemId: inventoryItem.id,
      accountId,
      rating: dto.rating,
      comment: dto.comment,
    });

    return this.reviewRepository.save(review);
  }

  async updateReview(
    reviewId: string,
    accountId: string,
    dto: UpdateProductReviewDto,
  ): Promise<ProductReview> {
    const review = await this.reviewRepository.findOne({
      where: { id: reviewId },
    });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (review.accountId !== accountId) {
      throw new ForbiddenException('You can only edit your own reviews');
    }

    if (dto.rating !== undefined) {
      review.rating = dto.rating;
    }

    if (dto.comment !== undefined) {
      review.comment = dto.comment;
    }

    return this.reviewRepository.save(review);
  }

  async getReviewsByInventoryItem(
    inventoryItemId: string,
  ): Promise<ProductReview[]> {
    return this.reviewRepository.find({
      where: { inventoryItemId },
      relations: { account: true },
      order: { createdAt: 'DESC' },
    });
  }

  async getRatingStats(
    inventoryItemId: string,
  ): Promise<ProductRatingStatsDto> {
    const reviews = await this.reviewRepository.find({
      where: { inventoryItemId },
      select: { rating: true },
    });

    const totalReviews = reviews.length;
    const averageRating =
      totalReviews > 0
        ? reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews
        : 0;

    const ratingDistribution = {
      1: reviews.filter((r) => r.rating === 1).length,
      2: reviews.filter((r) => r.rating === 2).length,
      3: reviews.filter((r) => r.rating === 3).length,
      4: reviews.filter((r) => r.rating === 4).length,
      5: reviews.filter((r) => r.rating === 5).length,
    };

    return {
      totalReviews,
      averageRating: Math.round(averageRating * 10) / 10,
      ratingDistribution,
    };
  }

  async deleteReview(reviewId: string, accountId: string): Promise<void> {
    const review = await this.reviewRepository.findOne({
      where: { id: reviewId },
    });

    if (!review) {
      throw new NotFoundException('Review not found');
    }

    if (review.accountId !== accountId) {
      throw new ForbiddenException('You can only delete your own reviews');
    }

    await this.reviewRepository.remove(review);
  }
}
