import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsNumberString,
  IsOptional,
  IsUUID,
  Min,
} from 'class-validator';

export class CreateProfitRecordDto {
  @ApiProperty({ format: 'uuid', description: 'Order ID' })
  @IsUUID()
  orderId!: string;

  @ApiProperty({ format: 'uuid', description: 'Product ID' })
  @IsUUID()
  productId!: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Seller ID (legacy)' })
  @IsOptional()
  @IsUUID()
  sellerId?: string;

  @ApiProperty({ example: 10, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;

  @ApiProperty({
    example: '500000.0000',
    description: 'Revenue decimal string',
  })
  @IsNumberString()
  revenue!: string;

  @ApiProperty({ example: '300000.0000', description: 'Cost decimal string' })
  @IsNumberString()
  cost!: string;
}
