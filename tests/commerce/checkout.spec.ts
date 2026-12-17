import { test, expect } from '../fixtures/auth.fixture';
import { expectEnvelope, expectNoSensitiveFields } from '../helpers/api-client';
import { dbQuery } from '../helpers/db';
import {
  addAllToCart,
  addToCart,
  cartItems,
  checkout,
  createProduct,
  createSellableProduct,
  idempotencyKey,
  inventoryStatuses,
  uniq,
  walletBalance,
} from '../helpers/test-data';
import {
  createDeposit,
  fundWallet,
  sendSepayWebhook,
} from '../helpers/wallet';

async function orderCount(accountId: string): Promise<number> {
  const [row] = await dbQuery<{ count: string }>(
    'SELECT COUNT(*) AS count FROM orders WHERE account_id = $1',
    [accountId],
  );
  return Number(row.count);
}

test.describe('C. Checkout flow', () => {
  test('successful checkout sells exactly the carted accounts, clears them from the cart and debits the wallet', async ({
    admin,
    anon,
    userA,
    userB,
  }) => {
    const item = await createSellableProduct(admin.api, {
      price: '100000',
      stock: 3,
    });
    // Buy the 1st and 3rd account: the 2nd (older than the 3rd) must stay.
    const bought = [item.inventoryItemIds[0], item.inventoryItemIds[2]];
    const boughtPayloads = [item.payloads[0], item.payloads[2]];
    await fundWallet(anon, userA.api, '500000');
    await addAllToCart(userA.api, bought);

    const result = await checkout(userA.api);
    const order = expectEnvelope(result, 201).order;

    // order + one order line per account
    expect(order).toMatchObject({
      accountId: userA.accountId,
      status: 'COMPLETED',
      paymentStatus: 'PAID',
      subtotal: '200000.0000',
      discountAmount: '0.0000',
      totalAmount: '200000.0000',
      refundedAmount: '0.0000',
      currency: 'VND',
      voucherId: null,
    });
    expect(order.items).toHaveLength(2);
    for (const line of order.items) {
      expect(line).toMatchObject({
        productId: item.productId,
        unitPrice: '100000.0000',
        quantity: 1,
        totalAmount: '100000.0000',
        variantName: null,
        sku: null,
      });
      expect(line).not.toHaveProperty('productVariantId');
    }

    // delivery payload: exactly the two bought accounts, decrypted
    const delivered = order.items.flatMap((line: any) => line.deliveryPayload);
    expect(delivered).toHaveLength(2);
    expect(delivered).toEqual(expect.arrayContaining(boughtPayloads));
    expectNoSensitiveFields(result.body);

    // inventory AVAILABLE -> RESERVED -> SOLD (nothing left RESERVED)
    expect(await inventoryStatuses(admin.api, item.productId)).toEqual({
      SOLD: 2,
      AVAILABLE: 1,
    });
    const inventoryRows = await dbQuery<{
      id: string;
      status: string;
      order_item_id: string | null;
      reserved_until: Date | null;
      sold_at: Date | null;
    }>(
      `SELECT id, status, order_item_id, reserved_until, sold_at
       FROM inventory_items WHERE product_id = $1 ORDER BY created_at`,
      [item.productId],
    );
    expect(inventoryRows.map((row) => row.status)).toEqual([
      'SOLD',
      'AVAILABLE',
      'SOLD',
    ]);
    const lineIds = order.items.map((line: any) => line.id);
    for (const row of inventoryRows.filter((r) => r.status === 'SOLD')) {
      expect(bought).toContain(row.id);
      expect(lineIds).toContain(row.order_item_id);
      expect(row.sold_at).not.toBeNull();
      expect(row.reserved_until).toBeNull();
    }
    expect(inventoryRows[1].order_item_id).toBeNull();

    // cart cleared, wallet debited exactly once
    expect(await cartItems(userA.api)).toEqual([]);
    expect(await walletBalance(userA.api)).toBe('300000.0000');
    const ledger = expectEnvelope(
      await userA.api.get('v1/wallet-transactions'),
      200,
    );
    const debits = ledger.items.filter((tx: any) => tx.orderId === order.id);
    expect(debits).toHaveLength(1);
    expect(debits[0]).toMatchObject({
      type: 'DEBIT',
      amount: '200000.0000',
      balanceBefore: '500000.0000',
      balanceAfter: '300000.0000',
      purpose: 'ORDER_PAYMENT',
    });

    // database rows
    const [dbOrder] = await dbQuery<{ total_amount: string; items: string }>(
      `SELECT o.total_amount,
              (SELECT COUNT(*) FROM order_items WHERE order_id = o.id) AS items
       FROM orders o WHERE o.id = $1`,
      [order.id],
    );
    expect(dbOrder.total_amount).toBe('200000.0000');
    expect(Number(dbOrder.items)).toBe(2);

    // delivery payload visibility: owner yes, other user no, admin no
    const own = expectEnvelope(
      await userA.api.get(`v1/orders/${order.id}`),
      200,
    );
    expect(
      own.order.items.flatMap((line: any) => line.deliveryPayload),
    ).toEqual(expect.arrayContaining(boughtPayloads));

    const other = await userB.api.get(`v1/orders/${order.id}`);
    expect(other.status).toBe(404);
    const otherList = expectEnvelope(await userB.api.get('v1/orders'), 200);
    expect(otherList.items).toEqual([]);

    const adminView = await admin.api.get(`v1/admin/orders/${order.id}`);
    const adminOrder = expectEnvelope(adminView, 200).order;
    for (const line of adminOrder.items) {
      expect(line.deliveryPayload).toBeUndefined();
    }
    for (const payload of boughtPayloads) {
      expect(JSON.stringify(adminView.body)).not.toContain(
        String(payload.code),
      );
    }

    const list = expectEnvelope(await userA.api.get('v1/orders'), 200);
    expect(list.items.map((entry: any) => entry.id)).toEqual([order.id]);
    for (const payload of boughtPayloads) {
      expect(JSON.stringify(list)).not.toContain(String(payload.code));
    }
  });

  test('checkout keeps cart lines that were not part of the order', async ({
    admin,
    anon,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 2 });
    await fundWallet(anon, userA.api, '100000');
    await addToCart(userA.api, item.inventoryItemIds[0]);
    expectEnvelope(await checkout(userA.api), 201);

    // Added after the order: still in the cart, never sold.
    await addToCart(userA.api, item.inventoryItemIds[1]);
    const lines = await cartItems(userA.api);
    expect(lines.map((line) => line.inventoryItemId)).toEqual([
      item.inventoryItemIds[1],
    ]);
  });

  test('checkout without Idempotency-Key is rejected and changes nothing', async ({
    admin,
    anon,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 1 });
    await fundWallet(anon, userA.api, '100000');
    await addToCart(userA.api, item.inventoryItemIds[0]);

    const result = await userA.api.post('v1/checkout', {});
    expect(result.status).toBe(400);
    expect(await orderCount(userA.accountId)).toBe(0);
    expect(await walletBalance(userA.api)).toBe('100000.0000');
    expect(await inventoryStatuses(admin.api, item.productId)).toEqual({
      AVAILABLE: 1,
    });
  });

  test('same Idempotency-Key + same body replays the first result', async ({
    admin,
    anon,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 2 });
    await fundWallet(anon, userA.api, '300000');
    await addToCart(userA.api, item.inventoryItemIds[0]);
    const key = idempotencyKey('replay');

    const first = await checkout(userA.api, {}, key);
    const order = expectEnvelope(first, 201).order;

    // Refill the cart: a replay must not sell it.
    await addToCart(userA.api, item.inventoryItemIds[1]);
    const second = await checkout(userA.api, {}, key);
    expect(expectEnvelope(second, 201).order).toEqual(order);

    expect(await orderCount(userA.accountId)).toBe(1);
    expect(await walletBalance(userA.api)).toBe('200000.0000');
    expect(await inventoryStatuses(admin.api, item.productId)).toEqual({
      SOLD: 1,
      AVAILABLE: 1,
    });
    expect(await cartItems(userA.api)).toHaveLength(1);
  });

  test('same Idempotency-Key + different body is rejected', async ({
    admin,
    anon,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 2 });
    await fundWallet(anon, userA.api, '300000');
    await addToCart(userA.api, item.inventoryItemIds[0]);
    const key = idempotencyKey('conflict');

    expectEnvelope(await checkout(userA.api, {}, key), 201);
    await addToCart(userA.api, item.inventoryItemIds[1]);

    const conflict = await checkout(userA.api, { voucherCode: 'OTHER' }, key);
    expect(conflict.status).toBe(409);
    expect(await orderCount(userA.accountId)).toBe(1);
    expect(await walletBalance(userA.api)).toBe('200000.0000');
  });

  test('an Idempotency-Key of one account cannot be replayed by another', async ({
    admin,
    anon,
    userA,
    userB,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 2 });
    await fundWallet(anon, userA.api, '100000');
    await fundWallet(anon, userB.api, '100000');
    await addToCart(userA.api, item.inventoryItemIds[0]);
    await addToCart(userB.api, item.inventoryItemIds[1]);
    const key = idempotencyKey('shared');

    const first = expectEnvelope(await checkout(userA.api, {}, key), 201).order;
    const second = await checkout(userB.api, {}, key);
    expect(second.status).toBe(409);
    expect(JSON.stringify(second.body)).not.toContain(first.id);
    expect(await orderCount(userB.accountId)).toBe(0);
    expect(await walletBalance(userB.api)).toBe('100000.0000');
  });

  test('BUG-014: two concurrent requests with the same Idempotency-Key produce one order and two identical responses', async ({
    admin,
    anon,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 2 });
    await fundWallet(anon, userA.api, '300000');
    await addToCart(userA.api, item.inventoryItemIds[0]);
    const key = idempotencyKey('race');

    const [one, two] = await Promise.all([
      checkout(userA.api, {}, key),
      checkout(userA.api, {}, key),
    ]);

    // Whatever the responses are, money and stock must move exactly once.
    expect(await orderCount(userA.accountId)).toBe(1);
    expect(await walletBalance(userA.api)).toBe('200000.0000');
    expect(await inventoryStatuses(admin.api, item.productId)).toEqual({
      SOLD: 1,
      AVAILABLE: 1,
    });

    // Contract: the second request is a replay, not an error.
    expect([one.status, two.status]).toEqual([201, 201]);
    expect(two.body.data.order.id).toBe(one.body.data.order.id);
  });

  test('two users racing for the same account: exactly one wins, the loser gets INVENTORY_NOT_AVAILABLE and keeps their money', async ({
    admin,
    anon,
    userA,
    userB,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 1 });
    const [accountId] = item.inventoryItemIds;
    await fundWallet(anon, userA.api, '100000');
    await fundWallet(anon, userB.api, '100000');
    await addToCart(userA.api, accountId);
    await addToCart(userB.api, accountId);

    const results = await Promise.all([
      checkout(userA.api),
      checkout(userB.api),
    ]);
    const statuses = results.map((result) => result.status).sort();
    expect(statuses).toEqual([201, 400]);

    expect(await inventoryStatuses(admin.api, item.productId)).toEqual({
      SOLD: 1,
    });

    const sessions = [userA, userB];
    const winnerIndex = results.findIndex((r) => r.status === 201);
    const loserIndex = results.findIndex((r) => r.status === 400);
    const winner = sessions[winnerIndex];
    const loser = sessions[loserIndex];
    expect(results[loserIndex].body.errorCode).toBe('INVENTORY_NOT_AVAILABLE');

    expect(await walletBalance(winner.api)).toBe('0.0000');
    expect(await orderCount(winner.accountId)).toBe(1);
    expect(await cartItems(winner.api)).toEqual([]);

    // Loser is fully rolled back: wallet unchanged, no order, no ledger debit.
    expect(await walletBalance(loser.api)).toBe('100000.0000');
    expect(await orderCount(loser.accountId)).toBe(0);
    expect(await cartItems(loser.api)).toHaveLength(1);
    const loserLedger = expectEnvelope(
      await loser.api.get('v1/wallet-transactions'),
      200,
    );
    expect(loserLedger.items.filter((tx: any) => tx.type === 'DEBIT')).toEqual(
      [],
    );

    // The single inventory item belongs to exactly one order item.
    const sold = await dbQuery<{ order_item_id: string }>(
      'SELECT order_item_id FROM inventory_items WHERE id = $1',
      [accountId],
    );
    expect(sold).toHaveLength(1);
    expect(sold[0].order_item_id).toBe(
      results[winnerIndex].body.data.order.items[0].id,
    );

    // The loser's cart line now reports the account as no longer purchasable.
    expect((await cartItems(loser.api))[0].isPurchasable).toBe(false);
  });

  test('overlapping carts, limited stock: never oversells', async ({
    admin,
    anon,
    userA,
    userB,
  }) => {
    // 3 accounts; both users want 2, sharing the middle one.
    const item = await createSellableProduct(admin.api, { stock: 3 });
    const [a, b, c] = item.inventoryItemIds;
    await fundWallet(anon, userA.api, '200000');
    await fundWallet(anon, userB.api, '200000');
    await addAllToCart(userA.api, [a, b]);
    await addAllToCart(userB.api, [b, c]);
    const results = await Promise.all([
      checkout(userA.api),
      checkout(userB.api),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(await inventoryStatuses(admin.api, item.productId)).toEqual({
      SOLD: 2,
      AVAILABLE: 1,
    });
    const balances = [
      await walletBalance(userA.api),
      await walletBalance(userB.api),
    ].sort();
    expect(balances).toEqual(['0.0000', '200000.0000']);
  });

  test('double submit with two different keys buys the cart only once', async ({
    admin,
    anon,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 2 });
    await fundWallet(anon, userA.api, '300000');
    await addToCart(userA.api, item.inventoryItemIds[0]);

    const results = await Promise.all([
      checkout(userA.api),
      checkout(userA.api),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
    expect(await orderCount(userA.accountId)).toBe(1);
    expect(await walletBalance(userA.api)).toBe('200000.0000');
    expect(await inventoryStatuses(admin.api, item.productId)).toEqual({
      SOLD: 1,
      AVAILABLE: 1,
    });
  });

  test('checkout with an empty cart is rejected', async ({ userA }) => {
    const result = await checkout(userA.api);
    expect(result.status).toBe(400);
    expect(await orderCount(userA.accountId)).toBe(0);
  });

  test('checkout fails when a carted account was sold to someone else and never hands out another one', async ({
    admin,
    anon,
    userA,
    userB,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 2 });
    const [first, second] = item.inventoryItemIds;
    await fundWallet(anon, userA.api, '300000');
    await fundWallet(anon, userB.api, '100000');
    await addToCart(userA.api, first);
    await addToCart(userB.api, first);
    expectEnvelope(await checkout(userB.api), 201);

    const result = await checkout(userA.api);
    expect(result.status).toBe(400);
    expect(result.body.errorCode).toBe('INVENTORY_NOT_AVAILABLE');
    expect(await orderCount(userA.accountId)).toBe(0);
    expect(await walletBalance(userA.api)).toBe('300000.0000');
    // The other AVAILABLE account was NOT substituted.
    expect(await inventoryStatuses(admin.api, item.productId)).toEqual({
      SOLD: 1,
      AVAILABLE: 1,
    });
    const [row] = await dbQuery<{ status: string }>(
      'SELECT status FROM inventory_items WHERE id = $1',
      [second],
    );
    expect(row.status).toBe('AVAILABLE');
    expect(await cartItems(userA.api)).toHaveLength(1);
  });

  test('checkout rejects an account whose price was reset to 0', async ({
    admin,
    anon,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 1 });
    await fundWallet(anon, userA.api, '100000');
    await addToCart(userA.api, item.inventoryItemIds[0]);
    expectEnvelope(
      await admin.api.patch(
        `v1/admin/inventory-items/${item.inventoryItemIds[0]}`,
        { price: '0' },
      ),
      200,
    );

    const result = await checkout(userA.api);
    expect(result.status).toBe(400);
    expect(result.body.errorCode).toBe('INVENTORY_NOT_AVAILABLE');
    expect(await orderCount(userA.accountId)).toBe(0);
    expect(await walletBalance(userA.api)).toBe('100000.0000');
    expect(await inventoryStatuses(admin.api, item.productId)).toEqual({
      AVAILABLE: 1,
    });
  });

  test('checkout rejects a Kho that became inactive', async ({
    admin,
    anon,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 1 });
    await fundWallet(anon, userA.api, '100000');
    await addToCart(userA.api, item.inventoryItemIds[0]);
    expectEnvelope(
      await admin.api.patch(`v1/admin/products/${item.productId}`, {
        status: 'INACTIVE',
      }),
      200,
    );

    const result = await checkout(userA.api);
    expect(result.status).toBe(400);
    expect(await orderCount(userA.accountId)).toBe(0);
    expect(await walletBalance(userA.api)).toBe('100000.0000');
  });

  test('order lines get a warranty expiry from the Kho warranty days', async ({
    admin,
    anon,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, {
      stock: 1,
      product: { warrantyDurationDays: 7 },
    });
    await fundWallet(anon, userA.api, '100000');
    await addToCart(userA.api, item.inventoryItemIds[0]);
    const order = expectEnvelope(await checkout(userA.api), 201).order;
    const expiry = new Date(order.items[0].warrantyExpiresAt).getTime();
    const sevenDays = 7 * 24 * 60 * 60 * 1000;
    expect(Math.abs(expiry - (Date.now() + sevenDays))).toBeLessThan(
      5 * 60 * 1000,
    );
  });

  test('an empty Kho next to the bought one is never touched by checkout', async ({
    admin,
    anon,
    userA,
  }) => {
    const other = await createProduct(admin.api);
    const item = await createSellableProduct(admin.api, { stock: 1 });
    await fundWallet(anon, userA.api, '100000');
    await addToCart(userA.api, item.inventoryItemIds[0]);
    expectEnvelope(await checkout(userA.api), 201);
    expect(await inventoryStatuses(admin.api, other.id)).toEqual({});
  });
});

test.describe('D. Money and wallet', () => {
  test('insufficient balance rolls back order, inventory, cart and wallet', async ({
    admin,
    anon,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, {
      price: '100000',
      stock: 2,
    });
    // Deposits are whole VND (DEP-01): 199999 is 1đ short of 2 x 100000.
    await fundWallet(anon, userA.api, '199999');
    await addAllToCart(userA.api, item.inventoryItemIds);

    const result = await checkout(userA.api);
    expect(result.status).toBe(400);

    expect(await orderCount(userA.accountId)).toBe(0);
    expect(await inventoryStatuses(admin.api, item.productId)).toEqual({
      AVAILABLE: 2,
    });
    const cart = await cartItems(userA.api);
    expect(cart).toHaveLength(2);
    expect(await walletBalance(userA.api)).toBe('199999.0000');
    const ledger = expectEnvelope(
      await userA.api.get('v1/wallet-transactions'),
      200,
    );
    expect(ledger.items.filter((tx: any) => tx.type === 'DEBIT')).toEqual([]);
  });

  test('paying with exactly the available balance leaves 0.0000', async ({
    admin,
    anon,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, {
      price: '100000',
      stock: 1,
    });
    await fundWallet(anon, userA.api, '100000');
    await addToCart(userA.api, item.inventoryItemIds[0]);
    expectEnvelope(await checkout(userA.api), 201);
    expect(await walletBalance(userA.api)).toBe('0.0000');
  });

  const precisionCases: {
    price: string;
    quantity: number;
    subtotal: string;
  }[] = [
    { price: '0.1', quantity: 3, subtotal: '0.3000' },
    { price: '19.99', quantity: 3, subtotal: '59.9700' },
    { price: '33333.3333', quantity: 3, subtotal: '99999.9999' },
    { price: '1234567.8901', quantity: 2, subtotal: '2469135.7802' },
  ];
  for (const { price, quantity, subtotal } of precisionCases) {
    test(`decimal precision: ${price} x ${quantity} accounts = ${subtotal}`, async ({
      admin,
      anon,
      userA,
    }) => {
      const item = await createSellableProduct(admin.api, {
        price,
        stock: quantity,
      });
      await fundWallet(anon, userA.api, '3000000');
      await addAllToCart(userA.api, item.inventoryItemIds);

      const order = expectEnvelope(await checkout(userA.api), 201).order;
      expect(order.subtotal).toBe(subtotal);
      expect(order.discountAmount).toBe('0.0000');
      expect(order.totalAmount).toBe(subtotal);
      expect(order.items).toHaveLength(quantity);

      const ledger = expectEnvelope(
        await userA.api.get('v1/wallet-transactions'),
        200,
      );
      const debit = ledger.items.find((tx: any) => tx.orderId === order.id);
      expect(debit.amount).toBe(subtotal);
      // balanceBefore - amount === balanceAfter, checked as integers (x 10^4)
      const scaled = (value: string) => BigInt(value.replace('.', ''));
      expect(scaled(debit.balanceBefore) - scaled(debit.amount)).toBe(
        scaled(debit.balanceAfter),
      );
    });
  }

  test('multi-Kho cart with different prices: subtotal is the exact sum of the lines', async ({
    admin,
    anon,
    userA,
  }) => {
    const first = await createSellableProduct(admin.api, {
      price: '0.7',
      stock: 3,
    });
    const second = await createSellableProduct(admin.api, {
      price: '0.1',
      stock: 1,
    });
    // Minimum deposit is 10000đ (DEP-01).
    await fundWallet(anon, userA.api, '10000');
    await addAllToCart(userA.api, first.inventoryItemIds);
    await addAllToCart(userA.api, second.inventoryItemIds);

    const order = expectEnvelope(await checkout(userA.api), 201).order;
    // 0.7 * 3 + 0.1 = 2.2 (binary floating point gives 2.1999999999999997)
    expect(order.subtotal).toBe('2.2000');
    expect(order.totalAmount).toBe('2.2000');
    expect(order.items).toHaveLength(4);
    expect(await walletBalance(userA.api)).toBe('9997.8000');
  });

  test('deposit: SePay webhook credits once, redeliveries are idempotent, bad keys are rejected', async ({
    anon,
    userA,
  }) => {
    const payment = await createDeposit(userA.api, '50000');
    expect(payment.status).toBe('PENDING');
    expect(await walletBalance(userA.api)).toBe('0.0000');

    const event = {
      id: uniq('sepay'),
      code: payment.paymentCode,
      transferAmount: 50000,
    };

    const forged = await sendSepayWebhook(anon, event, 'wrong-key');
    expect(forged.status).toBe(401);
    const unsigned = await anon.post('v1/payments/sepay/webhook', event);
    expect(unsigned.status).toBe(401);
    expect(await walletBalance(userA.api)).toBe('0.0000');

    const first = await sendSepayWebhook(anon, event);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ status: 'PROCESSED', duplicate: false });
    expect(await walletBalance(userA.api)).toBe('50000.0000');

    // SePay redelivers the same transaction id.
    const replay = await sendSepayWebhook(anon, event);
    expect(replay.body).toMatchObject({ status: 'PROCESSED', duplicate: true });
    expect(await walletBalance(userA.api)).toBe('50000.0000');

    // A second bank transfer with the same code is not auto-credited (DEP-07).
    const second = await sendSepayWebhook(anon, { ...event, id: uniq('sepay') });
    expect(second.body).toMatchObject({ status: 'NEEDS_REVIEW' });
    expect(await walletBalance(userA.api)).toBe('50000.0000');
  });

  test('deposit: the amount actually received is credited, not the requested one (DEP-05)', async ({
    anon,
    userA,
  }) => {
    const payment = await createDeposit(userA.api, '50000');
    const result = await sendSepayWebhook(anon, {
      id: uniq('sepay'),
      code: payment.paymentCode,
      transferAmount: 60000,
    });
    expect(result.body).toMatchObject({ status: 'PROCESSED' });
    expect(await walletBalance(userA.api)).toBe('60000.0000');
  });

  test('BUG-011: a later outgoing transfer with the same code must not flip an already credited deposit', async ({
    anon,
    userA,
  }) => {
    const payment = await createDeposit(userA.api, '70000');
    const credited = await sendSepayWebhook(anon, {
      id: uniq('sepay'),
      code: payment.paymentCode,
      transferAmount: 70000,
    });
    expect(credited.body).toMatchObject({ status: 'PROCESSED' });
    expect(await walletBalance(userA.api)).toBe('70000.0000');

    const outgoing = await sendSepayWebhook(anon, {
      id: uniq('sepay'),
      code: payment.paymentCode,
      transferAmount: 70000,
      transferType: 'out',
    });
    expect(outgoing.status).toBe(200);
    expect(outgoing.body.status).not.toBe('PROCESSED');

    const [row] = await dbQuery<{ status: string }>(
      'SELECT status FROM payment_transactions WHERE id = $1',
      [payment.id],
    );
    expect(row.status).toBe('SUCCEEDED');
    expect(await walletBalance(userA.api)).toBe('70000.0000');
  });
});
