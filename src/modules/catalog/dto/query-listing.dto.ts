import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export const LISTING_PRICE_REGEX = /^\d{1,15}(\.\d{1,4})?$/;

export enum ListingSort {
  NEWEST = 'newest',
  PRICE_ASC = 'price_asc',
  PRICE_DESC = 'price_desc',
}

export class QueryListingDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Lọc theo Kho' })
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ description: 'Lọc theo danh mục của Kho' })
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({
    maxLength: 100,
    description:
      'Khớp tên Kho hoặc publicMetadata.niche, không phân biệt hoa thường',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({
    example: '50000',
    description: 'Giá tài khoản >= (decimal string)',
  })
  @IsOptional()
  @Matches(LISTING_PRICE_REGEX, {
    message: 'minPrice must be a non-negative decimal string',
  })
  minPrice?: string;

  @ApiPropertyOptional({
    example: '200000',
    description: 'Giá tài khoản <= (decimal string)',
  })
  @IsOptional()
  @Matches(LISTING_PRICE_REGEX, {
    message: 'maxPrice must be a non-negative decimal string',
  })
  maxPrice?: string;

  @ApiPropertyOptional({ enum: ListingSort, default: ListingSort.NEWEST })
  @IsOptional()
  @IsEnum(ListingSort)
  sort?: ListingSort;
}
