import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsNotEmpty,
  IsNumberString,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';

export class ValidateCouponDto {
  @ApiProperty({ example: 'SUMMER2026', description: 'Coupon/voucher code' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Deprecated: phải trùng account của phiên đăng nhập',
  })
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @ApiPropertyOptional({
    description: 'Deprecated: server bỏ qua, role lấy từ phiên đăng nhập',
  })
  @IsOptional()
  @IsString()
  roleCode?: string;

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description: 'Product IDs in cart',
  })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  productIds?: string[];

  @ApiProperty({
    example: '500000.0000',
    description: 'Order total decimal string',
  })
  @IsNumberString()
  orderTotal!: string;
}

export class RecordCouponUsageDto {
  @ApiProperty({ format: 'uuid', description: 'Voucher ID' })
  @IsUUID()
  voucherId!: string;

  @ApiProperty({ format: 'uuid', description: 'Account ID' })
  @IsUUID()
  accountId!: string;

  @ApiProperty({ format: 'uuid', description: 'Order ID' })
  @IsUUID()
  orderId!: string;

  @ApiProperty({
    example: '50000.0000',
    description: 'Discount amount decimal string',
  })
  @IsNumberString()
  discountAmount!: string;
}

export class LinkCouponProductsDto {
  @ApiProperty({ type: [String], description: 'List of Product UUIDs' })
  @IsArray()
  @IsUUID('4', { each: true })
  productIds!: string[];
}
