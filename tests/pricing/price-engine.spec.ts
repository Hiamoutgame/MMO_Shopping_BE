import { test, expect } from '../fixtures/auth.fixture';
import { expectEnvelope, unwrap, type ApiClient } from '../helpers/api-client';
import type { Session } from '../helpers/auth';
import {
  deletePriceTiers,
  insertPriceTier,
  setProductPricing,
} from '../helpers/db';
import {
  DAY,
  addToCart,
  checkout,
  createInventory,
  createProduct,
  createVoucher,
  isoFromNow,
  randomId,
} from '../helpers/test-data';
import { fundWallet } from '../helpers/wallet';

/**
 * F. Pricing engine (single-owner shop, spec 004): roles are USER and ADMIN only.
 * Pipeline: Base -> Role/quantity tier -> Coupon -> Price floor (sequential,
 * never additive). Seasons, packages and seller referral codes were retired
 * (migration 1796800000000, spec 004 FR-015/FR-019).
 *
 * Price tiers have no admin API, so they are inserted straight into the test
 * database and removed afterwards.
 */
const tierIds: string[] = [];

async function pricedProduct(
  admin: ApiClient,
  basePrice: string | null = '100000',
  floor: string | null = null,
) {
  const product = await createProduct(admin);
  await setProductPricing(product.id, basePrice, floor);
  return product;
}

async function tier(input: Parameters<typeof insertPriceTier>[0]) {
  tierIds.push(await insertPriceTier(input));
}

function calculate(
  session: Session,
  body: Record<string, unknown>,
  client: ApiClient = session.api,
) {
  return client.post('v1/pricing/calculate', {
    accountId: session.accountId,
    quantity: 1,
    ...body,
  });
}

async function finalPrice(session: Session, body: Record<string, unknown>) {
  const result = await calculate(session, body);
  expect([200, 201]).toContain(result.status);
  return unwrap(result.body);
}

test.afterEach(async () => {
  await deletePriceTiers(tierIds.splice(0));
});

test.describe('F. Price engine - pipeline', () => {
  test('base price only', async ({ admin, userA }) => {
    const product = await pricedProduct(admin.api);
    const price = await finalPrice(userA, { productId: product.id });
    expect(price).toMatchObject({
      basePrice: '100000.0000',
      finalPrice: '100000.0000',
      totalDiscount: '0.0000',
    });
    for (const field of ['breakdown', 'priceFloor', 'floorEnforced']) {
      expect(price, `pricing leaks ${field}`).not.toHaveProperty(field);
    }
  });

  test('every account is priced with the USER tier (single-owner shop)', async ({
    admin,
    userA,
  }) => {
    const product = await pricedProduct(admin.api);
    await tier({
      productId: product.id,
      roleCode: 'USER',
      quantityFrom: 1,
      unitPrice: '95000',
    });
    await tier({
      productId: product.id,
      roleCode: 'ADMIN',
      quantityFrom: 1,
      unitPrice: '60000',
    });

    // PriceEngineService always resolves roleCode 'USER' (spec 004 FR-019);
    // an ADMIN tier is never applied, not even to the admin.
    expect(
      (await finalPrice(userA, { productId: product.id })).finalPrice,
    ).toBe('95000.0000');
    expect(
      (await finalPrice(admin, { productId: product.id })).finalPrice,
    ).toBe('95000.0000');
  });

  test('quantity tier boundaries', async ({ admin, userA }) => {
    const product = await pricedProduct(admin.api);
    await tier({
      productId: product.id,
      roleCode: 'USER',
      quantityFrom: 1,
      quantityTo: 9,
      unitPrice: '95000',
    });
    await tier({
      productId: product.id,
      roleCode: 'USER',
      quantityFrom: 10,
      quantityTo: 19,
      unitPrice: '90000',
    });
    await tier({
      productId: product.id,
      roleCode: 'USER',
      quantityFrom: 20,
      quantityTo: null,
      unitPrice: '85000',
    });

    const expectations: [number, string][] = [
      [1, '95000.0000'],
      [9, '95000.0000'],
      [10, '90000.0000'],
      [11, '90000.0000'],
      [19, '90000.0000'],
      [20, '85000.0000'],
      [21, '85000.0000'],
      [5000, '85000.0000'],
    ];
    for (const [quantity, expected] of expectations) {
      const price = await finalPrice(userA, {
        productId: product.id,
        quantity,
      });
      expect.soft(price.finalPrice, `quantity=${quantity}`).toBe(expected);
    }
  });

  test('inactive tiers and tiers of another product are ignored', async ({
    admin,
    userA,
  }) => {
    const product = await pricedProduct(admin.api);
    const other = await pricedProduct(admin.api);
    await tier({
      productId: product.id,
      roleCode: 'USER',
      quantityFrom: 1,
      unitPrice: '1000',
      isActive: false,
    });
    await tier({
      productId: other.id,
      roleCode: 'USER',
      quantityFrom: 1,
      unitPrice: '2000',
    });
    expect(
      (await finalPrice(userA, { productId: product.id })).finalPrice,
    ).toBe('100000.0000');
  });

  test('discounts are applied sequentially, not added together', async ({
    admin,
    userA,
  }) => {
    const product = await pricedProduct(admin.api);
    await tier({
      productId: product.id,
      roleCode: 'USER',
      quantityFrom: 1,
      unitPrice: '90000',
    });
    const voucher = await createVoucher(admin.api, {
      discountType: 'PERCENTAGE',
      discountValue: '10',
    });

    const price = await finalPrice(userA, {
      productId: product.id,
      couponCode: voucher.code,
    });
    // 100000 -> tier 90000 -> -10% = 81000 (additive would be 80000)
    expect(price.finalPrice).toBe('81000.0000');
    expect(price.totalDiscount).toBe('19000.0000');
    expect(price.discountPercentage).toBe('19.00');
  });

  test('retired pricing inputs (sellerCode, seasonId, packageId) are rejected', async ({
    admin,
    userA,
  }) => {
    const product = await pricedProduct(admin.api);
    for (const field of ['sellerCode', 'seasonId', 'packageId']) {
      const result = await calculate(userA, {
        productId: product.id,
        [field]: randomId(),
      });
      expect.soft(result.status, field).toBe(400);
    }
  });

  test('expired and inactive coupons are ignored', async ({ admin, userA }) => {
    const product = await pricedProduct(admin.api);
    const expired = await createVoucher(admin.api, {
      startsAt: isoFromNow(-2 * DAY),
      endsAt: isoFromNow(-DAY),
    });
    const inactive = await createVoucher(admin.api, { isActive: false });
    const future = await createVoucher(admin.api, {
      startsAt: isoFromNow(DAY),
      endsAt: isoFromNow(2 * DAY),
    });
    for (const voucher of [expired, inactive, future]) {
      const price = await finalPrice(userA, {
        productId: product.id,
        couponCode: voucher.code,
      });
      expect.soft(price.finalPrice, voucher.code).toBe('100000.0000');
    }
  });

  test('BUG-008: a coupon with no remaining uses is ignored', async ({
    admin,
    userA,
  }) => {
    const product = await pricedProduct(admin.api);
    // usageLimit 0: checkout treats it as exhausted.
    const exhausted = await createVoucher(admin.api, { usageLimit: 0 });
    const price = await finalPrice(userA, {
      productId: product.id,
      couponCode: exhausted.code,
    });
    expect(price.finalPrice).toBe('100000.0000');
  });

  test('coupon maximum discount cap', async ({ admin, userA }) => {
    const product = await pricedProduct(admin.api);
    const voucher = await createVoucher(admin.api, {
      discountType: 'PERCENTAGE',
      discountValue: '50',
      maximumDiscountAmount: '20000',
    });
    const price = await finalPrice(userA, {
      productId: product.id,
      couponCode: voucher.code,
    });
    expect(price.finalPrice).toBe('80000.0000');
  });

  test('price floor is enforced', async ({ admin, userA }) => {
    const product = await pricedProduct(admin.api, '100000', '90000');
    const voucher = await createVoucher(admin.api, {
      discountType: 'PERCENTAGE',
      discountValue: '50',
    });
    const price = await finalPrice(userA, {
      productId: product.id,
      couponCode: voucher.code,
    });
    expect(price).toMatchObject({
      finalPrice: '90000.0000',
      totalDiscount: '10000.0000',
    });

    // Floor not reached: untouched.
    const small = await createVoucher(admin.api, {
      discountType: 'PERCENTAGE',
      discountValue: '5',
    });
    const above = await finalPrice(userA, {
      productId: product.id,
      couponCode: small.code,
    });
    expect(above.finalPrice).toBe('95000.0000');
  });

  test('BUG-009: a fixed discount larger than the price never yields a negative price', async ({
    admin,
    userA,
  }) => {
    const product = await pricedProduct(admin.api);
    const voucher = await createVoucher(admin.api, {
      discountType: 'FIXED_AMOUNT',
      discountValue: '150000',
    });
    const price = await finalPrice(userA, {
      productId: product.id,
      couponCode: voucher.code,
    });
    expect(Number(price.finalPrice)).toBeGreaterThanOrEqual(0);
    expect(Number(price.totalDiscount)).toBeLessThanOrEqual(100000);
  });

  test('BUG-009: a product without a base price does not produce NaN/Infinity', async ({
    admin,
    userA,
  }) => {
    const product = await pricedProduct(admin.api, null);
    const result = await calculate(userA, { productId: product.id });
    const serialized = JSON.stringify(result.body);
    expect.soft(serialized).not.toMatch(/NaN|Infinity/);
    expect(result.status).toBeLessThan(500);
  });
});

test.describe('F. Price engine - input validation and access control', () => {
  test('BUG-009: unknown product or account returns 404, not 500', async ({
    admin,
    userA,
  }) => {
    const product = await pricedProduct(admin.api);
    const noProduct = await calculate(userA, { productId: randomId() });
    expect.soft(noProduct.status, 'unknown product').toBe(404);

    const noAccount = await userA.api.post('v1/pricing/calculate', {
      productId: product.id,
      accountId: randomId(),
      quantity: 1,
    });
    // accountId in the body is ignored: identity comes from the token, so the
    // caller simply gets their own customer price.
    expect.soft(noAccount.status, 'unknown account').toBe(201);
    expect.soft(unwrap(noAccount.body).finalPrice).toBe('100000.0000');
  });

  test('BUG-009: quantity must be a positive integer', async ({
    admin,
    userA,
  }) => {
    const product = await pricedProduct(admin.api);
    for (const quantity of [0, -1, 1.5, 'abc', null]) {
      const result = await calculate(userA, {
        productId: product.id,
        quantity,
      });
      expect.soft(result.status, `quantity=${String(quantity)}`).toBe(400);
    }
  });

  test('BUG-002: anonymous callers cannot use the price engine', async ({
    admin,
    anon,
    userA,
  }) => {
    const product = await pricedProduct(admin.api);
    const result = await calculate(userA, { productId: product.id }, anon);
    expect(result.status).toBe(401);
  });

  test('BUG-009: a USER cannot obtain ADMIN pricing by sending another accountId', async ({
    admin,
    userA,
  }) => {
    const product = await pricedProduct(admin.api);
    await tier({
      productId: product.id,
      roleCode: 'USER',
      quantityFrom: 1,
      unitPrice: '95000',
    });
    await tier({
      productId: product.id,
      roleCode: 'ADMIN',
      quantityFrom: 1,
      unitPrice: '60000',
    });

    // userA's token, the admin's accountId in the body.
    const result = await calculate(admin, { productId: product.id }, userA.api);
    if (result.status < 400) {
      expect(unwrap(result.body).finalPrice).toBe('95000.0000');
    } else {
      expect([400, 403]).toContain(result.status);
    }
  });
});

test.describe('F. Price engine - checkout integration', () => {
  test('checkout charges the price of the account itself, not the product tiers', async ({
    admin,
    anon,
    userA,
  }) => {
    // Spec 008: each TikTok account carries its own sell price (100000). The
    // Kho tier (95000) belongs to the price engine only and never reprices
    // an account at checkout.
    const product = await pricedProduct(admin.api);
    const inventory = await createInventory(admin.api, product.id, 1, {
      price: '100000',
    });
    await tier({
      productId: product.id,
      roleCode: 'USER',
      quantityFrom: 1,
      unitPrice: '95000',
    });

    await fundWallet(anon, userA.api, '100000');
    await addToCart(userA.api, inventory.ids[0]);
    const order = expectEnvelope(await checkout(userA.api), 201).order;

    expect(order.items[0].unitPrice).toBe('100000.0000');
    expect(order.totalAmount).toBe('100000.0000');
  });
});
