import { expect } from '@playwright/test';
import { ApiClient, expectEnvelope } from './api-client';
import { idempotencyKey, uniq } from './test-data';

export async function createDeposit(user: ApiClient, amount: string) {
  const result = await user.post(
    'v1/deposits',
    { amount },
    { headers: { 'Idempotency-Key': idempotencyKey('deposit') } },
  );
  const deposit = expectEnvelope(result, 201).deposit as {
    id: string;
    paymentCode: string;
    amount: string;
    currency: string;
    status: string;
  };
  return { ...deposit, merchantReference: deposit.paymentCode };
}

/** Posts one SePay bank-transaction webhook (same shape SePay sends). */
export async function sendSepayWebhook(
  anon: ApiClient,
  body: {
    id: string;
    code: string;
    transferAmount: number;
    transferType?: 'in' | 'out';
  },
  apiKey: string | undefined = process.env.SEPAY_WEBHOOK_API_KEY,
) {
  if (!apiKey) throw new Error('Missing SEPAY_WEBHOOK_API_KEY for local SePay fixture');
  return anon.post(
    'v1/payments/sepay/webhook',
    { transferType: 'in', ...body },
    { headers: { Authorization: `Apikey ${apiKey}` } },
  );
}

/** Credits the wallet through the real deposit + SePay webhook flow. */
export async function fundWallet(
  anon: ApiClient,
  user: ApiClient,
  amount: string,
): Promise<void> {
  const payment = await createDeposit(user, amount);
  const result = await sendSepayWebhook(anon, {
    id: uniq('sepay'),
    code: payment.paymentCode,
    transferAmount: Number(payment.amount),
  });
  expect(result.status).toBe(200);
  expect(result.body).toMatchObject({ success: true, status: 'PROCESSED' });
}
