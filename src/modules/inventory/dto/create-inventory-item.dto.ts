import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDefined,
  IsObject,
  IsOptional,
  IsUUID,
  Matches,
  ValidateNested,
} from 'class-validator';
import { PublicMetadataDto } from './public-metadata.dto';

export const COST_PRICE_REGEX = /^\d{1,15}(\.\d{1,4})?$/;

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

  @ApiPropertyOptional({ type: Object })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
