import { test, expect } from '../fixtures/auth.fixture';
import { expectEnvelope, type ApiClient } from '../helpers/api-client';
import {
  addToCart,
  createSellableProduct,
  idempotencyKey,
} from '../helpers/test-data';

/**
 * Payment status polling for direct (QR) checkout. Each test places its own
 * order through the real API: a sellable account, the buyer's cart, then
 * POST v1/checkout/direct. No external provider is called.
 */
async function placeDirectOrder(admin: ApiClient, buyer: ApiClient) {
  const item = await createSellableProduct(admin, {
    price: '100000',
    stock: 1,
  });
  await addToCart(buyer, item.inventoryItemIds[0]);
  const result = await buyer.post(
    'v1/checkout/direct',
    { email: 'buyer@example.test', paymentMethod: 'SEPAY_DIRECT' },
    { headers: { 'Idempotency-Key': idempotencyKey('direct') } },
  );
  const data = expectEnvelope(result, 201);
  // Contract POST_checkout_direct_payment.md: a single envelope with data.orderId.
  expect(
    data.orderId,
    'checkout/direct must not double-wrap the envelope',
  ).toEqual(expect.any(String));
  return {
    orderId: data.orderId as string,
    paymentCode: data.paymentCode as string,
  };
}

test.describe('Payment Status Polling', () => {
  test('GET /v1/orders/:orderId/payment-status - owner access', async ({
    admin,
    userA,
  }) => {
    const { orderId } = await placeDirectOrder(admin.api, userA.api);
    const data = expectEnvelope(
      await userA.api.get(`v1/orders/${orderId}/payment-status`),
      200,
    );
    expect(data.orderId).toBe(orderId);
    expect(data.paymentStatus).toBeDefined();
    expect(data.orderStatus).toBeDefined();
    expect(data.remainingSeconds).toBeGreaterThanOrEqual(0);
  });

  test('GET /v1/orders/:orderId/payment-status - payment code access (guest)', async ({
    admin,
    anon,
    userA,
  }) => {
    const { orderId, paymentCode } = await placeDirectOrder(
      admin.api,
      userA.api,
    );
    const data = expectEnvelope(
      await anon.get(`v1/orders/${orderId}/payment-status`, {
        params: { paymentCode },
      }),
      200,
    );
    expect(data.orderId).toBe(orderId);
  });

  test('GET /v1/orders/:orderId/payment-status - access denied without auth', async ({
    admin,
    anon,
    userA,
  }) => {
    const { orderId } = await placeDirectOrder(admin.api, userA.api);
    expect((await anon.get(`v1/orders/${orderId}/payment-status`)).status).toBe(
      403,
    );
  });
});
