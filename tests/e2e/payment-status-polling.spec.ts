import { test, expect } from '@playwright/test';

const BASE_URL = process.env.API_BASE_URL || 'http://localhost:3000';

test.describe('Payment Status Polling', () => {
  let authToken: string;
  let orderId: string;
  let paymentCode: string;

  test.beforeAll(async ({ request }) => {
    const login = await request.post(`${BASE_URL}/v1/auth/login`, {
      data: { email: 'admin@example.com', password: 'Admin@123' },
    });
    const body = await login.json();
    authToken = body.data.tokens.accessToken;

    const orderResponse = await request.post(
      `${BASE_URL}/v1/checkout/direct`,
      {
        headers: {
          Authorization: `Bearer ${authToken}`,
          'idempotency-key': `test-${Date.now()}`,
        },
        data: {
          email: 'test@example.com',
          cartItems: [
            { productVariantId: 'variant-id', quantity: 1 },
          ],
          paymentMethod: 'SEPAY_DIRECT',
        },
      },
    );
    const orderBody = await orderResponse.json();
    orderId = orderBody.data.order.id;
    paymentCode = orderBody.data.order.paymentCode;
  });

  test('GET /v1/orders/:orderId/payment-status - owner access', async ({
    request,
  }) => {
    const response = await request.get(
      `${BASE_URL}/v1/orders/${orderId}/payment-status`,
      {
        headers: { Authorization: `Bearer ${authToken}` },
      },
    );
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.orderId).toBe(orderId);
    expect(body.data.paymentStatus).toBeDefined();
    expect(body.data.orderStatus).toBeDefined();
    expect(body.data.remainingSeconds).toBeGreaterThanOrEqual(0);
  });

  test('GET /v1/orders/:orderId/payment-status - payment code access (guest)', async ({
    request,
  }) => {
    const response = await request.get(
      `${BASE_URL}/v1/orders/${orderId}/payment-status?paymentCode=${paymentCode}`,
    );
    expect(response.ok()).toBeTruthy();
    const body = await response.json();
    expect(body.success).toBe(true);
    expect(body.data.orderId).toBe(orderId);
  });

  test('GET /v1/orders/:orderId/payment-status - access denied without auth', async ({
    request,
  }) => {
    const response = await request.get(
      `${BASE_URL}/v1/orders/${orderId}/payment-status`,
    );
    expect(response.status()).toBe(403);
  });
});
