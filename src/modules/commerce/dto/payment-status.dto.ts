export class PaymentStatusResponseDto {
  orderId: string;
  paymentStatus: string;
  orderStatus: string;
  paidAt?: Date;
  expiresAt?: Date;
  remainingSeconds?: number;
}
