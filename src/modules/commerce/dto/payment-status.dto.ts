import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PaymentStatusResponseDto {
  @ApiProperty({ format: 'uuid' })
  orderId: string;

  @ApiProperty({ example: 'PAID' })
  paymentStatus: string;

  @ApiProperty({ example: 'COMPLETED' })
  orderStatus: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  paidAt?: Date;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  expiresAt?: Date;

  @ApiPropertyOptional({ example: 300 })
  remainingSeconds?: number;
}
