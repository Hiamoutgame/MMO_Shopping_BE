import { Injectable, Logger } from '@nestjs/common';

export interface LoopAnimationData {
  customerName: string;
  productName: string;
  amount: string;
  currency: string;
  isGuest: boolean;
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  async pushLoopAnimation(data: LoopAnimationData): Promise<void> {
    const displayCustomerName = data.isGuest
      ? this.anonymizeGuestName(data.customerName)
      : data.customerName;

    const notification = {
      type: 'purchase_animation',
      customerName: displayCustomerName,
      productName: this.truncateProductName(data.productName),
      amount: data.amount,
      currency: data.currency,
      timestamp: new Date().toISOString(),
    };

    this.logger.log(
      `[Loop Animation] ${displayCustomerName} purchased ${notification.productName} for ${data.amount} ${data.currency}`,
    );

    await this.broadcastNotification(notification);
  }

  private anonymizeGuestName(email: string): string {
    const parts = email.split('@');
    if (parts.length !== 2) return 'Guest User';

    const localPart = parts[0];
    if (localPart.length <= 2) return `${localPart}***@${parts[1]}`;

    const visible = localPart.slice(0, 2);
    return `${visible}***@${parts[1]}`;
  }

  private truncateProductName(productName: string): string {
    const maxLength = 50;
    if (productName.length <= maxLength) return productName;
    return `${productName.slice(0, maxLength - 3)}...`;
  }

  private broadcastNotification(notification: unknown): Promise<void> {
    this.logger.debug('Broadcasting notification:', notification);

    // TODO: Integrate with WebSocket Gateway or SSE
    // Options:
    // 1. WebSocket: @nestjs/websockets + socket.io
    // 2. SSE: Create SSE endpoint in controller
    // 3. Use existing notification system if available

    // For now, just log. When integrated:
    // - WebSocket: this.wsGateway.broadcast('purchase-animation', notification)
    // - SSE: this.sseService.send('purchase-animation', notification)
    return Promise.resolve();
  }
}
