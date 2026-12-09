import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDate,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateNested,
} from 'class-validator';

export class PackageProductItemDto {
  @ApiProperty({ format: 'uuid', description: 'Product ID' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;
}

export class CreatePackageDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Season ID' })
  @IsOptional()
  @IsUUID()
  seasonId?: string;

  @ApiProperty({ example: 'Combo 10 TikTok Accounts' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: 'combo-10-tiktok-accounts' })
  @IsString()
  @IsNotEmpty()
  slug!: string;

  @ApiPropertyOptional({ example: 'Bundle of 10 aged TikTok accounts' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({ example: 10, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiProperty({ example: '500000.0000', description: 'Display price decimal string' })
  @IsNumberString()
  displayPrice!: string;

  @ApiProperty({ example: '50000.0000', description: 'Unit price decimal string' })
  @IsNumberString()
  unitPrice!: string;

  @ApiProperty({ type: [String], example: ['USER'] })
  @IsArray()
  @IsString({ each: true })
  applicableRoles!: string[];

  @ApiPropertyOptional({ example: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startDate?: Date;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endDate?: Date;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;

  @ApiProperty({ type: [PackageProductItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => PackageProductItemDto)
  products!: PackageProductItemDto[];
}

export class UpdatePackageDto {
  @ApiPropertyOptional({ example: 'Combo 10 TikTok Accounts Updated' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: 'Updated description' })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ example: 10, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional({ example: '480000.0000' })
  @IsOptional()
  @IsNumberString()
  displayPrice?: string;

  @ApiPropertyOptional({ example: '48000.0000' })
  @IsOptional()
  @IsNumberString()
  unitPrice?: string;

  @ApiPropertyOptional({ type: [String], example: ['USER'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  applicableRoles?: string[];

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  sortOrder?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startDate?: Date;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endDate?: Date;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, any>;
}
