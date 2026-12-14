import { ApiProperty, PartialType } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

// DB check chk_inventory_items_public_metadata_required_keys ép các số về int4.
const MAX_INT4 = 2147483647;

export class PublicMetadataDto {
  @ApiProperty({ example: 12500 })
  @IsInt()
  @Min(0)
  @Max(MAX_INT4)
  followerCount!: number;

  @ApiProperty({ example: 85 })
  @IsInt()
  @Min(0)
  @Max(MAX_INT4)
  videoCount!: number;

  @ApiProperty({ example: 'Beauty & Makeup' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  niche!: string;
}

export class UpdatePublicMetadataDto extends PartialType(PublicMetadataDto) {}
