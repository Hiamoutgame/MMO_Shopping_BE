import { Test, TestingModule } from '@nestjs/testing';
import { NotificationService } from './notification.service';

describe('NotificationService', () => {
  let service: NotificationService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [NotificationService],
    }).compile();

    service = module.get<NotificationService>(NotificationService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('pushLoopAnimation', () => {
    it('should format notification for authenticated user', async () => {
      const logSpy = jest.spyOn(service['logger'], 'log');

      await service.pushLoopAnimation({
        customerName: 'John Doe',
        productName: 'Premium Account',
        amount: '100000',
        currency: 'VND',
        isGuest: false,
      });

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('John Doe purchased Premium Account'),
      );
    });

    it('should anonymize guest user email', async () => {
      const logSpy = jest.spyOn(service['logger'], 'log');

      await service.pushLoopAnimation({
        customerName: 'guest@example.com',
        productName: 'Premium Account',
        amount: '100000',
        currency: 'VND',
        isGuest: true,
      });

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('gu***@example.com'),
      );
    });

    it('should truncate long product names', async () => {
      const logSpy = jest.spyOn(service['logger'], 'log');
      const longProductName = 'A'.repeat(100);

      await service.pushLoopAnimation({
        customerName: 'John Doe',
        productName: longProductName,
        amount: '100000',
        currency: 'VND',
        isGuest: false,
      });

      const logCall = logSpy.mock.calls[0][0] as string;
      const productNameInLog = logCall.split('purchased ')[1].split(' for')[0];

      expect(productNameInLog.length).toBeLessThanOrEqual(50);
      expect(productNameInLog).toContain('...');
    });

    it('should handle short guest email gracefully', async () => {
      const logSpy = jest.spyOn(service['logger'], 'log');

      await service.pushLoopAnimation({
        customerName: 'ab@example.com',
        productName: 'Product',
        amount: '50000',
        currency: 'VND',
        isGuest: true,
      });

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('ab***@example.com'),
      );
    });

    it('should handle invalid email format', async () => {
      const logSpy = jest.spyOn(service['logger'], 'log');

      await service.pushLoopAnimation({
        customerName: 'invalid-email',
        productName: 'Product',
        amount: '50000',
        currency: 'VND',
        isGuest: true,
      });

      expect(logSpy).toHaveBeenCalledWith(
        expect.stringContaining('Guest User'),
      );
    });

    it('should include timestamp in notification', async () => {
      const debugSpy = jest.spyOn(service['logger'], 'debug');

      await service.pushLoopAnimation({
        customerName: 'John Doe',
        productName: 'Product',
        amount: '100000',
        currency: 'VND',
        isGuest: false,
      });

      const expectedPayload: { type: string; timestamp: string } = {
        type: 'purchase_animation',
        timestamp: expect.any(String) as string,
      };
      expect(debugSpy).toHaveBeenCalledWith(
        'Broadcasting notification:',
        expect.objectContaining(expectedPayload),
      );
    });
  });
});
