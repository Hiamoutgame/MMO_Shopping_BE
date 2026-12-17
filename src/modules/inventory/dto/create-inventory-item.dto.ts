import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsDefined,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  ValidateNested,
} from 'class-validator';
import { PublicMetadataDto } from './public-metadata.dto';

export const COST_PRICE_REGEX = /^\d{1,15}(\.\d{1,4})?$/;
export const PREVIEW_IMAGE_URL_REGEX = /^(https?:\/\/.+|\/api\/uploads\/.+)$/;
export const MAX_PREVIEW_IMAGES = 20;

export class CreateInventoryItemDto {
  @ApiProperty({ description: 'Kho (Product) TikTok chứa tài khoản' })
  @IsUUID()
  productId!: string;

  @ApiProperty({
    example: '120000.0000',
    description: 'Giá bán tài khoản, decimal string >= 0 (chỉ bán khi > 0)',
  })
  @Matches(COST_PRICE_REGEX, {
    message: 'price must be a non-negative decimal string',
  })
  price!: string;

  @ApiProperty({ type: Object })
  @IsObject()
  payload!: Record<string, unknown>;

  @ApiProperty({ type: PublicMetadataDto })
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => PublicMetadataDto)
  publicMetadata!: PublicMetadataDto;

  @ApiPropertyOptional({
    example: '25000.0000',
    description: 'Giá vốn decimal string >= 0 (chỉ trả trong API admin)',
    nullable: true,
  })
  @IsOptional()
  @Matches(COST_PRICE_REGEX, {
    message: 'costPrice must be a non-negative decimal string',
  })
  costPrice?: string | null;

  @ApiPropertyOptional({
    type: [String],
    example: ['https://cdn.example.com/inventory-images/profile.webp'],
    description:
      'Danh sách URL ảnh xem trước của tài khoản (tùy chọn khi nháp)',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(MAX_PREVIEW_IMAGES)
  @IsString({ each: true })
  @Matches(PREVIEW_IMAGE_URL_REGEX, {
    each: true,
    message: 'Each preview image must be a valid HTTP(S) or /api/uploads URL',
  })
  previewImages?: string[];

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
