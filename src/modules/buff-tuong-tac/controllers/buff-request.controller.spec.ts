import { INestApplication, ValidationPipe } from '@nestjs/common';
import type { Server } from 'http';
import { BuffCampaign } from '../entities/buff-campaign.entity';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { of, throwError } from 'rxjs';
import request from 'supertest';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { TangTuongTacApiService } from '../../external-integrations/services/tang-tuong-tac-api.service';
import { BuffRequest } from '../entities/buff-request.entity';
import { CampaignStatus } from '../enums/campaign-status.enum';
import { BuffWorkerProcessor } from '../processors/buff-worker.processor';
import { BuffStatusPollerService } from '../services/buff-status-poller.service';
import { BuffTuongTacService } from '../services/buff-tuong-tac.service';
import { BuffRequestController } from './buff-request.controller';

describe('Buff order HTTP contract', () => {
  const campaignId = '11111111-1111-4111-8111-111111111111';
  const accountId = '22222222-2222-4222-8222-222222222222';
  const url = `/api/v1/buff-tuong-tac/campaigns/${campaignId}/requests`;
  const link = 'https://www.tiktok.com/@demo/video/123';
  const campaign = {
    id: campaignId,
    platform: 'tiktok',
    productId: 'product-1',
    status: CampaignStatus.ACTIVE,
    startTime: new Date('2020-01-01'),
    endTime: new Date('2099-01-01'),
    externalServiceId: 42,
    externalMinQuantity: 2,
    externalMaxQuantity: 100,
    maxQuantityPerOrder: 20,
    externalServiceType: 'Default',
  };
  const campaignRepo = {
    findOne: jest.fn(),
    save: jest.fn<Promise<unknown>, [object]>(),
    manager: {
      transaction: (run: (manager: unknown) => unknown) =>
        run({
          findOne: () => Promise.resolve(null),
          create: (_entity: unknown, data: object) => data,
          save: (entity: unknown, data: object) =>
            entity === BuffCampaign
              ? campaignRepo.save(data)
              : Promise.resolve({ id: 'product-1', ...data }),
        }),
    },
  };
  const settings = { getGroup: jest.fn().mockResolvedValue({}) };
  const repo = {
    findOne: jest.fn(),
    find: jest.fn(),
    create: jest.fn((data: Record<string, unknown>) => data),
    save: jest.fn(),
    update: jest.fn(),
  };
  const price = { calculatePrice: jest.fn() };
  const crypto = {
    hashLookup: jest.fn(() => 'hash'),
    encryptJson: jest.fn(
      (value: unknown) => `encrypted:${JSON.stringify(value)}`,
    ),
    decryptJson: jest.fn(
      (value: string) =>
        JSON.parse(value.slice('encrypted:'.length)) as unknown,
    ),
  };
  const queue = { add: jest.fn() };
  const http = { post: jest.fn() };
  const api = new TangTuongTacApiService(
    http as never,
    new ConfigService({ TANG_TUONG_TAC_API_KEY: 'test-key' }),
  );
  const service = new BuffTuongTacService(
    campaignRepo as never,
    repo as never,
    {} as never,
    price as never,
    crypto as never,
    api,
    queue as never,
    settings as never,
  );
  const poller = new BuffStatusPollerService(repo as never, api);
  const worker = new BuffWorkerProcessor(
    repo as never,
    api,
    crypto as never,
    poller,
  );
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [BuffRequestController],
      providers: [
        { provide: getRepositoryToken(BuffRequest), useValue: repo },
        { provide: BuffTuongTacService, useValue: service },
        { provide: TangTuongTacApiService, useValue: api },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: import('@nestjs/common').ExecutionContext) => {
          context
            .switchToHttp()
            .getRequest<{ user?: { subject: string } }>().user = {
            subject: accountId,
          };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication({ logger: false });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    campaignRepo.findOne.mockResolvedValue({ ...campaign });
    campaignRepo.save.mockImplementation((data: object) =>
      Promise.resolve(data),
    );
    repo.findOne.mockResolvedValue(null);
    repo.find.mockResolvedValue([]);
    repo.create.mockImplementation((data: object) => data);
    repo.save.mockImplementation((data: object) =>
      Promise.resolve({ id: 'request-1', ...data }),
    );
    repo.update.mockResolvedValue({ affected: 1 });
    price.calculatePrice.mockResolvedValue({ finalPrice: '2.0000' });
    queue.add.mockResolvedValue(undefined);
    http.post.mockReturnValue(of({ data: { order: 123 } }));
  });

  afterAll(async () => {
    await app?.close();
  });

  it('accepts the two-field body and sends the quantity in a provider form', async () => {
    await request(app.getHttpServer() as Server)
      .post(url)
      .send({ targetAccount: link, requestedQuantity: 5 })
      .expect(201)
      .expect(
        ({
          body,
        }: {
          body: { success: boolean; data: Record<string, unknown> };
        }) => {
          expect(body.success).toBe(true);
          expect(body.data.requestedQuantity).toBe(5);
          expect(Object.keys(body.data).sort()).toEqual([
            'campaignId',
            'cancelledAt',
            'currency',
            'id',
            'joinedAt',
            'requestedQuantity',
            'status',
            'targetMasked',
            'unitPrice',
          ]);
          expect(JSON.stringify(body)).not.toContain(link);
        },
      );
    expect(queue.add).toHaveBeenCalledWith(
      'create-buff-order',
      { buffRequestId: 'request-1' },
      expect.objectContaining({ jobId: 'request-1' }),
    );
    const saved = repo.create.mock.calls[0][0];
    repo.findOne.mockResolvedValue({ id: 'request-1', ...saved, campaign });
    await worker.handleCreateBuffOrder({
      data: { buffRequestId: 'request-1' },
    } as never);
    const [, body, options] = http.post.mock.calls[0] as [
      string,
      string,
      { headers: Record<string, string> },
    ];
    expect(Object.fromEntries(new URLSearchParams(body))).toEqual({
      key: 'test-key',
      action: 'add',
      service: '42',
      link,
      quantity: '5',
    });
    expect(options.headers['Content-Type']).toBe(
      'application/x-www-form-urlencoded',
    );
    expect(repo.update).toHaveBeenLastCalledWith(expect.anything(), {
      externalOrderId: '123',
      status: 'PROCESSING',
    });
  });

  it('counts comments, encrypts them and sends them without quantity', async () => {
    campaignRepo.findOne.mockResolvedValue({
      ...campaign,
      externalServiceType: 'Custom Comments',
    });
    await request(app.getHttpServer() as Server)
      .post(url)
      .send({ targetAccount: link, comments: [' First ', 'Second'] })
      .expect(201)
      .expect(({ body }: { body: { data: { requestedQuantity: number } } }) => {
        expect(body.data.requestedQuantity).toBe(2);
        expect(JSON.stringify(body)).not.toContain('First');
      });
    expect(price.calculatePrice).toHaveBeenCalledWith(
      expect.objectContaining({ quantity: 2 }),
    );
    const saved = repo.create.mock.calls[0][0] as {
      externalSubmission?: { encryptedComments?: string };
      [key: string]: unknown;
    };
    expect(saved.externalSubmission?.encryptedComments).toBe(
      'encrypted:["First","Second"]',
    );
    repo.findOne.mockResolvedValue({ id: 'request-1', ...saved, campaign });
    await worker.handleCreateBuffOrder({
      data: { buffRequestId: 'request-1' },
    } as never);
    const [, formBody] = http.post.mock.calls[0] as [string, string];
    expect(Object.fromEntries(new URLSearchParams(formBody))).toEqual({
      key: 'test-key',
      action: 'add',
      service: '42',
      link,
      comments: 'First\nSecond',
    });
  });

  it.each([
    { requestedQuantity: 1 },
    { requestedQuantity: 21 },
    { requestedQuantity: '5' },
    { requestedQuantity: 5, comments: ['Wrong type'] },
    { requestedQuantity: 5, campaignId: accountId },
  ])('rejects an invalid order body %j', async (fields) => {
    await request(app.getHttpServer() as Server)
      .post(url)
      .send({ targetAccount: link, ...fields })
      .expect(400);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('rejects blank or multiline comments and unconfigured campaigns', async () => {
    campaignRepo.findOne.mockResolvedValueOnce({
      ...campaign,
      externalServiceType: 'Custom Comments',
    });
    await request(app.getHttpServer() as Server)
      .post(url)
      .send({ targetAccount: link, comments: [' ', 'a\nb'] })
      .expect(400);
    campaignRepo.findOne.mockResolvedValueOnce({
      ...campaign,
      externalServiceId: null,
    });
    await request(app.getHttpServer() as Server)
      .post(url)
      .send({ targetAccount: link, requestedQuantity: 5 })
      .expect(400);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('permits the same link in a second campaign and rejects it within the original campaign', async () => {
    const secondCampaignId = '33333333-3333-4333-8333-333333333333';
    campaignRepo.findOne.mockImplementation(
      ({ where }: { where: { id: string } }) =>
        Promise.resolve({
          ...campaign,
          id: where.id,
        }),
    );
    repo.findOne.mockImplementation(
      ({ where }: { where: { campaignId: string } }) =>
        Promise.resolve(
          where.campaignId === campaignId ? { id: 'already-open' } : null,
        ),
    );
    const payload = { targetAccount: link, requestedQuantity: 5 };
    await request(app.getHttpServer() as Server)
      .post(url)
      .send(payload)
      .expect(409);
    await request(app.getHttpServer() as Server)
      .post(url.replace(campaignId, secondCampaignId))
      .send(payload)
      .expect(201);
    expect(repo.create).toHaveBeenCalledWith(
      expect.objectContaining({ campaignId: secondCampaignId }),
    );
  });

  it('saves the provider configuration and rejects unsupported service types', async () => {
    http.post.mockReturnValueOnce(
      of({
        data: [
          {
            service: 43,
            type: 'Custom Comments',
            rate: '0.5',
            min: '3',
            max: '80',
          },
        ],
      }),
    );
    const saved = await service.updateCampaign(campaignId, {
      platform: 'youtube',
      externalServiceId: 43,
    });
    expect(saved).toEqual(
      expect.objectContaining({
        platform: 'youtube',
        externalServiceId: 43,
        externalServiceType: 'Custom Comments',
        externalMinQuantity: 3,
        externalMaxQuantity: 80,
      }),
    );
    http.post.mockReturnValueOnce(
      of({
        data: [{ service: 44, type: 'Special', min: '3', max: '80' }],
      }),
    );
    await expect(
      service.updateCampaign(campaignId, { externalServiceId: 44 }),
    ).rejects.toThrow('Select a supported provider service');
    expect(campaignRepo.save).toHaveBeenCalledTimes(1);
  });

  it('recovers a saved request after the queue is temporarily unavailable', async () => {
    queue.add.mockRejectedValueOnce(new Error('Redis unavailable'));
    await request(app.getHttpServer() as Server)
      .post(url)
      .send({ targetAccount: link, requestedQuantity: 5 })
      .expect(201);
    repo.find.mockResolvedValue([{ id: 'request-1' }]);
    await service.enqueuePendingRequests();
    expect(queue.add).toHaveBeenCalledTimes(2);
    expect(queue.add.mock.calls[0]).toEqual(queue.add.mock.calls[1]);
  });

  it.each([
    {
      response: () => throwError(() => new Error('timeout')),
      status: 'CHECKING',
    },
    { response: () => of({ data: {} }), status: 'CHECKING' },
    {
      response: () => of({ data: { error: 'Provider rejected the link' } }),
      status: 'FAILED',
    },
  ])(
    'handles a failed or uncertain submission without a second send ($status)',
    async ({ response, status }) => {
      repo.findOne.mockResolvedValue({
        id: 'request-1',
        status: 'PENDING',
        encryptedTarget: crypto.encryptJson(link),
        campaign,
        requestedQuantity: 5,
      });
      repo.update
        .mockResolvedValueOnce({ affected: 1 })
        .mockResolvedValueOnce({ affected: 0 });
      http.post.mockReturnValue(response());
      const job = { data: { buffRequestId: 'request-1' } } as never;
      await Promise.all([
        worker.handleCreateBuffOrder(job),
        worker.handleCreateBuffOrder(job),
      ]);
      expect(http.post).toHaveBeenCalledTimes(1);
      expect(repo.update).toHaveBeenLastCalledWith(
        expect.anything(),
        expect.objectContaining({ status }),
      );
    },
  );

  it.each([
    ['Completed', '-2', 'COMPLETED', 100, 0],
    ['Partial', '30', 'PARTIAL_SUCCESS', 70, 30],
    ['Canceled', '100', 'CANCELLED', 0, 100],
    ['In progress', '30', 'PROCESSING', 70, 0],
  ])(
    'records provider status %s with remains %s',
    async (status, remains, mapped, completed, failed) => {
      repo.find.mockResolvedValue([
        {
          id: 'request-1',
          status: 'PROCESSING',
          requestedQuantity: 100,
          externalOrderId: '123',
        },
      ]);
      http.post.mockReturnValue(of({ data: { status, remains } }));
      poller.requestReload();
      await poller.pollBuffRequestStatuses();
      expect(repo.update).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'request-1',
          status: 'PROCESSING',
          externalOrderId: '123',
        }),
        expect.objectContaining({
          status: mapped,
          completedQuantity: completed,
          failedQuantity: failed,
        }),
      );
    },
  );

  it('polls the provider without touching the DB until something changes', async () => {
    repo.find.mockResolvedValue([
      {
        id: 'request-2',
        status: 'PROCESSING',
        requestedQuantity: 100,
        completedQuantity: 0,
        failedQuantity: 0,
        externalOrderId: '456',
      },
    ]);
    http.post.mockReturnValue(
      of({ data: { status: 'In progress', remains: '100' } }),
    );
    poller.requestReload();
    await poller.pollBuffRequestStatuses();
    await poller.pollBuffRequestStatuses();
    expect(repo.find).toHaveBeenCalledTimes(1);
    expect(repo.update).not.toHaveBeenCalled();
    expect(http.post).toHaveBeenCalledTimes(2);

    http.post.mockReturnValue(
      of({ data: { status: 'Completed', remains: '0' } }),
    );
    await poller.pollBuffRequestStatuses();
    expect(repo.update).toHaveBeenCalledTimes(1);

    http.post.mockClear();
    await poller.pollBuffRequestStatuses();
    expect(http.post).not.toHaveBeenCalled();
    expect(repo.find).toHaveBeenCalledTimes(1);
  });

  it('sweeps pending requests from the DB only after an enqueue failure', async () => {
    await service.enqueuePendingRequests();
    repo.find.mockClear();
    await service.enqueuePendingRequests();
    expect(repo.find).not.toHaveBeenCalled();
  });
});
