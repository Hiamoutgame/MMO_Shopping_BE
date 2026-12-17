import { Repository } from 'typeorm';
import { UserActivityLog } from '../entities/user-activity-log.entity';
import { UserActivityAction } from '../enums/user-activity-action.enum';
import { ActivityLogService } from './activity-log.service';

describe('ActivityLogService', () => {
  const createService = () => {
    const repo = {
      create: jest.fn((data: Partial<UserActivityLog>) => ({ ...data })),
      save: jest.fn((data: Partial<UserActivityLog>) =>
        Promise.resolve({ id: 'log-1', ...data }),
      ),
      createQueryBuilder: jest.fn(),
    };
    const service = new ActivityLogService(
      repo as unknown as Repository<UserActivityLog>,
    );
    return { service, repo };
  };

  it('redacts sensitive fields and truncates long userAgent', async () => {
    const { service, repo } = createService();
    const longUa = 'x'.repeat(700);

    await service.record({
      accountId: 'user-1',
      action: UserActivityAction.LOGIN_SUCCESS,
      ipAddress: '127.0.0.1',
      userAgent: longUa,
      metadata: {
        password: 'plain-password',
        token: 'jwt-secret',
        payload: 'secret-payload',
        note: 'ok',
      },
    });

    expect(repo.save).toHaveBeenCalledTimes(1);
    const savedArg = repo.save.mock.calls[0][0];
    expect(savedArg.userAgent).toHaveLength(500);
    expect(savedArg.metadata).toEqual({
      password: '[REDACTED]',
      token: '[REDACTED]',
      payload: '[REDACTED]',
      note: 'ok',
    });
  });

  it('swallows DB errors so activity logging never breaks main flow', async () => {
    const { service, repo } = createService();
    repo.save.mockRejectedValueOnce(new Error('DB connection lost'));

    await expect(
      service.record({
        action: UserActivityAction.LOGIN_FAILED,
        ipAddress: '1.2.3.4',
      }),
    ).resolves.toBeUndefined();
  });
});
