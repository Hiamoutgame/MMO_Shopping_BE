import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsDate,
  IsInt,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
  Min,
} from 'class-validator';

export class CreatePurchaseBatchDto {
  @ApiProperty({ format: 'uuid', description: 'Product ID' })
  @IsUUID()
  productId!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Season ID' })
  @IsOptional()
  @IsUUID()
  seasonId?: string;

  @ApiProperty({ example: 'BATCH-2026-001' })
  @IsString()
  @IsNotEmpty()
  batchNumber!: string;

  @ApiProperty({ example: 100, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiProperty({ example: '25000.0000', description: 'Cost per unit decimal string' })
  @IsNumberString()
  costPerUnit!: string;

  @ApiPropertyOptional({ example: 'Supplier A' })
  @IsOptional()
  @IsString()
  supplier?: string;

  @ApiProperty({ type: String, format: 'date-time', example: '2026-12-07T00:00:00.000Z' })
  @Type(() => Date)
  @IsDate()
  purchaseDate!: Date;

  @ApiPropertyOptional({ example: 'First batch of Q4' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class UpdatePurchaseBatchDto {
  @ApiPropertyOptional({ example: 'BATCH-2026-001-REV' })
  @IsOptional()
  @IsString()
  batchNumber?: string;

  @ApiPropertyOptional({ example: 120, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity?: number;

  @ApiPropertyOptional({ example: '24000.0000' })
  @IsOptional()
  @IsNumberString()
  costPerUnit?: string;

  @ApiPropertyOptional({ example: 'Supplier B' })
  @IsOptional()
  @IsString()
  supplier?: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  purchaseDate?: Date;

  @ApiPropertyOptional({ example: 'Adjusted quantity' })
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CreateCostTierDto {
  @ApiProperty({ format: 'uuid', description: 'Product ID' })
  @IsUUID()
  productId!: string;

  @ApiProperty({ example: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantityFrom!: number;

  @ApiPropertyOptional({ example: 50, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantityTo?: number;

  @ApiProperty({ example: '25000.0000', description: 'Cost per unit decimal string' })
  @IsNumberString()
  costPerUnit!: string;
}

export class UpdateCostTierDto {
  @ApiPropertyOptional({ example: 10, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantityFrom?: number;

  @ApiPropertyOptional({ example: 100, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantityTo?: number;

  @ApiPropertyOptional({ example: '22000.0000' })
  @IsOptional()
  @IsNumberString()
  costPerUnit?: string;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
