import { test, expect } from '../fixtures/auth.fixture';
import { expectEnvelope, expectErrorEnvelope } from '../helpers/api-client';
import { dbQuery } from '../helpers/db';
import {
  addToCart,
  cartItems,
  createInventory,
  createProduct,
  createSellableProduct,
  randomId,
} from '../helpers/test-data';

test.describe('C. Shopping cart', () => {
  test('user adds an account, re-adding is idempotent, and removes it', async ({
    admin,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, {
      stock: 2,
      price: '120000',
    });
    const [first, second] = item.inventoryItemIds;

    const created = await userA.api.post('v1/cart/items', {
      inventoryItemId: first,
    });
    const cart = expectEnvelope(created, 201).cart;
    expect(cart.accountId).toBe(userA.accountId);
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0]).toMatchObject({
      inventoryItemId: first,
      price: '120000.0000',
      isPurchasable: true,
    });
    expect(cart.items[0].product).toMatchObject({ id: item.productId });
    expect(cart.items[0]).not.toHaveProperty('quantity');
    expect(cart.items[0]).not.toHaveProperty('variant');
    expect(JSON.stringify(cart)).not.toContain(String(item.payloads[0].code));

    // Adding the same account again is a no-op: 200, still one line.
    const again = await userA.api.post('v1/cart/items', {
      inventoryItemId: first,
    });
    expect(expectEnvelope(again, 200).cart.items).toHaveLength(1);

    // A second account makes a second line.
    const two = await addToCart(userA.api, second);
    expect(two.items).toHaveLength(2);

    // Database state mirrors the API: one row per account, no quantity column.
    const rows = await dbQuery<{ inventory_item_id: string }>(
      `SELECT ci.inventory_item_id FROM cart_items ci
       JOIN carts c ON c.id = ci.cart_id WHERE c.account_id = $1`,
      [userA.accountId],
    );
    expect(rows.map((row) => row.inventory_item_id).sort()).toEqual(
      [first, second].sort(),
    );

    // PATCH /cart/items/:id no longer exists.
    const lineId = two.items[0].id as string;
    const patch = await userA.api.patch(`v1/cart/items/${lineId}`, {
      quantity: 2,
    });
    expect(patch.status).toBe(404);

    const removed = await userA.api.delete(`v1/cart/items/${lineId}`);
    expect(expectEnvelope(removed, 200)).toEqual({ deleted: true });
    expect(await cartItems(userA.api)).toHaveLength(1);
  });

  test('the body must be exactly { inventoryItemId: uuid }', async ({
    admin,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 1 });
    const bodies: unknown[] = [
      {},
      { inventoryItemId: 'not-a-uuid' },
      { inventoryItemId: null },
      { productVariantId: item.inventoryItemIds[0] },
      { inventoryItemId: item.inventoryItemIds[0], quantity: 2 },
    ];
    for (const body of bodies) {
      const result = await userA.api.post('v1/cart/items', body);
      expect.soft(result.status, JSON.stringify(body)).toBe(400);
    }
    expect(await cartItems(userA.api)).toEqual([]);
  });

  test('unknown, unsellable and hidden accounts cannot be added', async ({
    admin,
    userA,
  }) => {
    const missing = await userA.api.post('v1/cart/items', {
      inventoryItemId: randomId(),
    });
    expectErrorEnvelope(missing, 400, 'INVENTORY_NOT_AVAILABLE');

    // Price 0 means "not for sale yet".
    const product = await createProduct(admin.api);
    const free = await createInventory(admin.api, product.id, 1, {
      price: '0',
    });
    const freeResult = await userA.api.post('v1/cart/items', {
      inventoryItemId: free.ids[0],
    });
    expectErrorEnvelope(freeResult, 400, 'INVENTORY_NOT_AVAILABLE');

    // Draft Kho.
    const draft = await createSellableProduct(admin.api);
    expectEnvelope(
      await admin.api.patch(`v1/admin/products/${draft.productId}`, {
        status: 'DRAFT',
      }),
      200,
    );
    const draftResult = await userA.api.post('v1/cart/items', {
      inventoryItemId: draft.inventoryItemIds[0],
    });
    expectErrorEnvelope(draftResult, 400, 'INVENTORY_NOT_AVAILABLE');

    expect(await cartItems(userA.api)).toEqual([]);
  });

  test('IDOR: a user cannot read or delete another user cart item', async ({
    admin,
    userA,
    userB,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 2 });
    const cartA = await addToCart(userA.api, item.inventoryItemIds[0]);
    const lineA = cartA.items[0].id as string;

    // B never sees A's cart.
    const cartB = expectEnvelope(await userB.api.get('v1/cart'), 200).cart;
    expect(cartB.accountId).toBe(userB.accountId);
    expect(cartB.id).not.toBe(cartA.id);
    expect(cartB.items).toEqual([]);

    const remove = await userB.api.delete(`v1/cart/items/${lineA}`);
    expect(remove.status).toBe(404);

    // A's line is untouched.
    const after = await cartItems(userA.api);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({
      id: lineA,
      inventoryItemId: item.inventoryItemIds[0],
    });
  });

  test('IDOR: voucher validation and checkout reject a foreign cartId', async ({
    admin,
    userA,
    userB,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 2 });
    const cartA = await addToCart(userA.api, item.inventoryItemIds[0]);
    await addToCart(userB.api, item.inventoryItemIds[1]);

    const validate = await userB.api.post('v1/vouchers/validate', {
      code: 'ANY',
      cartId: cartA.id,
    });
    expect(validate.status).toBe(403);

    const checkout = await userB.api.post(
      'v1/checkout',
      { cartId: cartA.id },
      { headers: { 'Idempotency-Key': randomId() } },
    );
    expect(checkout.status).toBe(403);
    expect(await cartItems(userA.api)).toHaveLength(1);
  });

  test('favorites are scoped to the current account', async ({
    admin,
    userA,
    userB,
  }) => {
    const product = await createProduct(admin.api);
    const added = await userA.api.post('v1/favorites', {
      productId: product.id,
    });
    expectEnvelope(added, 201);

    const listA = expectEnvelope(await userA.api.get('v1/favorites'), 200);
    expect(listA.favorites.map((f: any) => f.productId)).toContain(product.id);
    const listB = expectEnvelope(await userB.api.get('v1/favorites'), 200);
    expect(listB.favorites).toEqual([]);

    // B "removing" it must not affect A.
    const removeByB = await userB.api.delete(`v1/favorites/${product.id}`);
    expect(expectEnvelope(removeByB, 200)).toEqual({ deleted: false });
    const still = expectEnvelope(await userA.api.get('v1/favorites'), 200);
    expect(still.favorites).toHaveLength(1);
  });
});
