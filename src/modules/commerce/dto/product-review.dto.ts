import { ApiProperty, ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

const RawValue = () =>
  Transform(
    ({ obj, key }: { obj: Record<string, unknown>; key: string }) => obj[key],
  );

export class CreateProductReviewDto {
  @ApiProperty({ description: 'Order Item ID' })
  @IsUUID()
  orderItemId!: string;

  @ApiProperty({ description: 'Rating từ 1-5 sao' })
  @RawValue()
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;

  @ApiPropertyOptional({ description: 'Nhận xét của khách hàng' })
  @IsOptional()
  @Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) => {
    const raw = obj[key];
    return typeof raw === 'string' ? raw.trim() : raw;
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  comment?: string;
}

export class UpdateProductReviewDto {
  @ApiPropertyOptional({ description: 'Rating từ 1-5 sao' })
  @IsOptional()
  @RawValue()
  @IsInt()
  @Min(1)
  @Max(5)
  rating?: number;

  @ApiPropertyOptional({ description: 'Nhận xét của khách hàng' })
  @IsOptional()
  @Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) => {
    const raw = obj[key];
    return typeof raw === 'string' ? raw.trim() : raw;
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  comment?: string;
}

export class ProductReviewResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  orderItemId!: string;

  @ApiProperty()
  inventoryItemId!: string;

  @ApiProperty()
  accountId!: string;

  @ApiProperty()
  rating!: number;

  @ApiPropertyOptional()
  comment?: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class PublicProductReviewDto extends PickType(ProductReviewResponseDto, [
  'id',
  'rating',
  'comment',
  'createdAt',
] as const) {}

export class ProductRatingStatsDto {
  @ApiProperty({ description: 'Tổng số reviews' })
  totalReviews!: number;

  @ApiProperty({ description: 'Rating trung bình' })
  averageRating!: number;

  @ApiProperty({ description: 'Phân bố theo số sao' })
  ratingDistribution!: {
    1: number;
    2: number;
    3: number;
    4: number;
    5: number;
  };
}
