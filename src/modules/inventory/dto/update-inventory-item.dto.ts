import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  ValidateNested,
} from 'class-validator';
import {
  COST_PRICE_REGEX,
  MAX_PREVIEW_IMAGES,
  PREVIEW_IMAGE_URL_REGEX,
} from './create-inventory-item.dto';
import { UpdatePublicMetadataDto } from './public-metadata.dto';
import { InventoryItemStatus } from '../enums/inventory-item-status.enum';

export class UpdateInventoryItemDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({
    example: '120000.0000',
    description: 'Giá bán decimal string >= 0',
  })
  @IsOptional()
  @Matches(COST_PRICE_REGEX, {
    message: 'price must be a non-negative decimal string',
  })
  price?: string;

  @ApiPropertyOptional({
    example: '25000.0000',
    description: 'Giá vốn decimal string >= 0, null để xóa giá vốn',
    nullable: true,
  })
  @IsOptional()
  @Matches(COST_PRICE_REGEX, {
    message: 'costPrice must be a non-negative decimal string',
  })
  costPrice?: string | null;

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  payload?: Record<string, unknown>;

  @ApiPropertyOptional({ type: UpdatePublicMetadataDto })
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => UpdatePublicMetadataDto)
  publicMetadata?: UpdatePublicMetadataDto;

  @ApiPropertyOptional({ enum: InventoryItemStatus })
  @IsOptional()
  @IsEnum(InventoryItemStatus)
  status?: InventoryItemStatus;

  @ApiPropertyOptional({
    type: [String],
    description: 'Thay thế danh sách ảnh xem trước (giữ nguyên thứ tự)',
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
