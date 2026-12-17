import { INestApplication, ValidationPipe } from '@nestjs/common';
import type { Server } from 'http';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import request from 'supertest';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { Account } from '../../identity/entities/account.entity';
import { DepositService } from '../services/deposit.service';
import { FinanceService } from '../services/finance.service';
import { AdminFinanceController } from './finance.controller';

describe('Admin wallet self-credit access', () => {
  const url = '/api/v1/admin/wallet/credit';
  const creditOwnAdminWallet = jest.fn();
  let app: INestApplication;
  let adminToken: string;
  let userToken: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [JwtModule.register({ secret: 'admin-credit-test' })],
      controllers: [AdminFinanceController],
      providers: [
        {
          provide: getRepositoryToken(Account),
          useValue: {
            findOne: ({ where }: { where: { id: string } }) =>
              Promise.resolve({
                id: where.id,
                role: { code: where.id === 'admin-id' ? 'ADMIN' : 'USER' },
              }),
          },
        },
        { provide: FinanceService, useValue: { creditOwnAdminWallet } },
        { provide: DepositService, useValue: {} },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({ canActivate: () => true })
      .compile();
    const jwt = module.get(JwtService);
    adminToken = jwt.sign({ subject: 'admin-id' });
    userToken = jwt.sign({ subject: 'user-id', roleCode: 'ADMIN' });
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    await app.init();
  });

  beforeEach(() => creditOwnAdminWallet.mockReset());
  afterAll(async () => {
    await app?.close();
  });

  function post(token: string) {
    return request(app.getHttpServer() as Server)
      .post(url)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'credit-1');
  }

  it('takes the destination from the signed-in admin', async () => {
    creditOwnAdminWallet.mockResolvedValue({
      walletTransaction: { amount: '50000.0000' },
    });
    await post(adminToken).send({ amount: '50000' }).expect(201);
    expect(creditOwnAdminWallet).toHaveBeenCalledWith(
      'admin-id',
      '50000',
      'credit-1',
    );
  });

  it('rejects guests and accounts with USER as their current database role', async () => {
    await request(app.getHttpServer() as Server)
      .post(url)
      .send({ amount: '50000' })
      .expect(401);
    await post(userToken).send({ amount: '50000' }).expect(403);
    expect(creditOwnAdminWallet).not.toHaveBeenCalled();
  });

  it.each([
    { amount: '50000', accountId: 'user-id' },
    { amount: '0' },
    { amount: '-100' },
    { amount: '1.5' },
    { amount: 50000 },
  ])('rejects invalid input %j', async (body) => {
    await post(adminToken).send(body).expect(400);
    expect(creditOwnAdminWallet).not.toHaveBeenCalled();
  });
});
