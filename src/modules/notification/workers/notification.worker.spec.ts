import { Test, TestingModule } from '@nestjs/testing';
import { NotificationWorker } from './notification.worker';
import {
  LoopAnimationData,
  NotificationService,
} from '../services/notification/notification.service';
import { Job } from 'bull';

describe('NotificationWorker', () => {
  let worker: NotificationWorker;
  let notificationService: NotificationService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NotificationWorker,
        {
          provide: NotificationService,
          useValue: {
            pushLoopAnimation: jest.fn(),
          },
        },
      ],
    }).compile();

    worker = module.get<NotificationWorker>(NotificationWorker);
    notificationService = module.get<NotificationService>(NotificationService);
  });

  it('should be defined', () => {
    expect(worker).toBeDefined();
  });

  describe('handlePushLoopAnimation', () => {
    it('should process notification job successfully', async () => {
      const jobData = {
        customerName: 'John Doe',
        productName: 'Premium Account',
        amount: '100000',
        currency: 'VND',
        isGuest: false,
      };

      const mockJob = {
        id: '123',
        data: jobData,
      } as Job<LoopAnimationData>;

      const pushSpy = jest.spyOn(notificationService, 'pushLoopAnimation');
      await worker.handlePushLoopAnimation(mockJob);

      expect(pushSpy).toHaveBeenCalledWith(jobData);
    });

    it('should handle guest user notification', async () => {
      const jobData = {
        customerName: 'guest@example.com',
        productName: 'Basic Account',
        amount: '50000',
        currency: 'VND',
        isGuest: true,
      };

      const mockJob = {
        id: '456',
        data: jobData,
      } as Job<LoopAnimationData>;

      const pushSpy = jest.spyOn(notificationService, 'pushLoopAnimation');
      await worker.handlePushLoopAnimation(mockJob);

      expect(pushSpy).toHaveBeenCalledWith(jobData);
    });

    it('should throw error when notification service fails', async () => {
      const jobData = {
        customerName: 'John Doe',
        productName: 'Premium Account',
        amount: '100000',
        currency: 'VND',
        isGuest: false,
      };

      const mockJob = {
        id: '789',
        data: jobData,
      } as Job<LoopAnimationData>;

      const error = new Error('Broadcast failed');
      jest
        .spyOn(notificationService, 'pushLoopAnimation')
        .mockRejectedValue(error);

      await expect(worker.handlePushLoopAnimation(mockJob)).rejects.toThrow(
        'Broadcast failed',
      );
    });
  });
});
