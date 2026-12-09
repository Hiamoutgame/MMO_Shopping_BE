import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';
import { TestCampaignStatus } from '../enums/test-campaign-status.enum';

export class CreateProfitRecordDto {
  @ApiProperty({ format: 'uuid', description: 'Order ID' })
  @IsUUID()
  orderId!: string;

  @ApiProperty({ format: 'uuid', description: 'Product ID' })
  @IsUUID()
  productId!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Season ID' })
  @IsOptional()
  @IsUUID()
  seasonId?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Seller ID (legacy)' })
  @IsOptional()
  @IsUUID()
  sellerId?: string;

  @ApiProperty({ example: 10, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiProperty({ example: '500000.0000', description: 'Revenue decimal string' })
  @IsNumberString()
  revenue!: string;

  @ApiProperty({ example: '300000.0000', description: 'Cost decimal string' })
  @IsNumberString()
  cost!: string;
}

export class CreateTestCampaignDto {
  @ApiProperty({ format: 'uuid', description: 'Product ID' })
  @IsUUID()
  productId!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Season ID' })
  @IsOptional()
  @IsUUID()
  seasonId?: string;

  @ApiProperty({ example: 'Test TikTok US Q4' })
  @IsString()
  @IsNotEmpty()
  name!: string;

  @ApiProperty({ example: '2000000.0000', description: 'Test budget decimal string' })
  @IsNumberString()
  testBudget!: string;

  @ApiProperty({ example: 50, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  testQuantity!: number;

  @ApiProperty({ example: '40000.0000', description: 'Cost per unit decimal string' })
  @IsNumberString()
  costPerUnit!: string;

  @ApiProperty({ type: String, format: 'date-time', example: '2026-12-07T00:00:00.000Z' })
  @Type(() => Date)
  @IsDate()
  startDate!: Date;
}

export class UpdateTestCampaignDto {
  @ApiPropertyOptional({ example: 'Test TikTok US Q4 Updated' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ example: '2500000.0000' })
  @IsOptional()
  @IsNumberString()
  testBudget?: string;

  @ApiPropertyOptional({ example: 60, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  testQuantity?: number;

  @ApiPropertyOptional({ example: '42000.0000' })
  @IsOptional()
  @IsNumberString()
  costPerUnit?: string;

  @ApiPropertyOptional({ example: 25, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  soldQuantity?: number;

  @ApiPropertyOptional({ example: '1500000.0000' })
  @IsOptional()
  @IsNumberString()
  revenue?: string;

  @ApiPropertyOptional({ example: '450000.0000' })
  @IsOptional()
  @IsNumberString()
  profit?: string;

  @ApiPropertyOptional({ enum: TestCampaignStatus })
  @IsOptional()
  @IsEnum(TestCampaignStatus)
  status?: TestCampaignStatus;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endDate?: Date;

  @ApiPropertyOptional({ example: 'High conversion rate, ready to scale' })
  @IsOptional()
  @IsString()
  conclusions?: string;
}

export class RecordCampaignSalesDto {
  @ApiProperty({ example: 5, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiProperty({ example: '100000.0000', description: 'Sale price decimal string' })
  @IsNumberString()
  salePrice!: string;
}

export class CompleteCampaignDto {
  @ApiPropertyOptional({ example: 'Campaign completed profitably' })
  @IsOptional()
  @IsString()
  conclusions?: string;
}
