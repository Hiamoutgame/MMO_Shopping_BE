import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaymentMethod } from '../enums/payment-method.enum';

export class CheckoutDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cartId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  voucherCode?: string;
}

export class CheckoutDirectDto {
  @ApiPropertyOptional({
    description:
      'Cart ID to checkout. If not provided, creates one-time order from items array.',
  })
  @IsOptional()
  @IsUUID()
  cartId?: string;

  @ApiPropertyOptional({
    description: 'Voucher code for discount',
    maxLength: 50,
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  voucherCode?: string;

  @ApiProperty({
    description: 'Customer email for order delivery and OTP verification',
    example: 'customer@example.com',
  })
  @IsEmail()
  email!: string;

  @ApiProperty({
    description:
      'Payment method: WALLET (existing) or SEPAY_DIRECT (new direct payment)',
    enum: PaymentMethod,
    default: PaymentMethod.SEPAY_DIRECT,
  })
  @IsEnum(PaymentMethod)
  paymentMethod!: PaymentMethod;

  @ApiPropertyOptional({
    description:
      'Email verification token (required for guest checkout, optional for authenticated users)',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  verificationToken?: string;
}

export class ValidateVoucherDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  cartId?: string;

  @ApiPropertyOptional()
  @IsString()
  @MaxLength(50)
  code!: string;
}
