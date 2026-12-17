import { test, expect } from '../fixtures/auth.fixture';
import { expectEnvelope, expectNoSensitiveFields } from '../helpers/api-client';
import { dbQuery } from '../helpers/db';
import {
  createProduct,
  createSellableProduct,
  inventoryStatuses,
  PUBLIC_METADATA,
  randomId,
  uniq,
} from '../helpers/test-data';

test.describe('C. Catalog - admin creates sellable products', () => {
  test('admin creates Kho -> accounts with their own price; user sees the Kho without variants', async ({
    admin,
    anon,
    userA,
  }) => {
    // 1. Kho (Product) with the warranty days
    const slug = uniq('prod').replace(/_/g, '-');
    const productResult = await admin.api.post('v1/admin/products', {
      name: uniq('prod'),
      slug,
      description: 'e2e product',
      status: 'ACTIVE',
      warrantyDurationDays: 7,
    });
    const product = expectEnvelope(productResult, 201).product;
    expect(product).toMatchObject({
      slug,
      status: 'ACTIVE',
      warrantyDurationDays: 7,
    });
    expect(product).not.toHaveProperty('variants');

    // The variant routes are gone.
    const variantRoute = await admin.api.post(
      `v1/admin/products/${product.id}/variants`,
      { sku: uniq('sku'), name: 'x', price: '1000', fulfillmentType: 'AUTO' },
    );
    expect(variantRoute.status).toBe(404);

    // 2. inventory item with its own price and preview image
    const payload = { code: uniq('secret') };
    const inventoryResult = await admin.api.post('v1/admin/inventory-items', {
      productId: product.id,
      price: '125000.5',
      costPrice: '60000',
      payload,
      previewImages: ['https://cdn.example.com/preview-1.webp'],
      publicMetadata: PUBLIC_METADATA,
    });
    const inventory = expectEnvelope(inventoryResult, 201).inventoryItem;
    expect(inventory).toMatchObject({
      productId: product.id,
      price: '125000.5000',
      status: 'AVAILABLE',
      orderItemId: null,
      previewImages: ['https://cdn.example.com/preview-1.webp'],
    });
    expect(inventory).not.toHaveProperty('productVariantId');
    expectNoSensitiveFields(inventoryResult.body);
    expect(JSON.stringify(inventoryResult.body)).not.toContain(payload.code);

    // Database state: payload is stored encrypted, never in clear text.
    const [row] = await dbQuery<{
      encrypted_payload: string;
      status: string;
      price: string;
    }>(
      'SELECT encrypted_payload, status, price FROM inventory_items WHERE id = $1',
      [inventory.id],
    );
    expect(row.status).toBe('AVAILABLE');
    expect(Number(row.price)).toBe(125000.5);
    expect(row.encrypted_payload.startsWith('v1:')).toBe(true);
    expect(row.encrypted_payload).not.toContain(payload.code);

    // 3. anonymous and logged-in users see the Kho with a price summary, no variants
    for (const client of [anon, userA.api]) {
      const result = await client.get(`v1/products/${product.id}`);
      const publicProduct = expectEnvelope(result, 200).product;
      expect(publicProduct.id).toBe(product.id);
      expect(publicProduct).not.toHaveProperty('variants');
      expect(publicProduct).toMatchObject({
        minPrice: '125000.5000',
        totalAvailable: 1,
        warrantyDurationDays: 7,
      });
      expect(JSON.stringify(publicProduct)).not.toContain(payload.code);
      expect(JSON.stringify(publicProduct)).not.toContain('costPrice');
    }

    // 4. the account shows on the grid as one cell
    const grid = expectEnvelope(
      await anon.get('v1/listings', { params: { productId: product.id } }),
      200,
    );
    expect(grid.items.map((entry: any) => entry.id)).toEqual([inventory.id]);

    expect(await inventoryStatuses(admin.api, product.id)).toEqual({
      AVAILABLE: 1,
    });
  });

  test('draft and inactive products are hidden from the public catalog', async ({
    admin,
    anon,
  }) => {
    const draft = await createProduct(admin.api, { status: 'DRAFT' });
    expect((await anon.get(`v1/products/${draft.id}`)).status).toBe(404);

    const active = await createProduct(admin.api);
    expect((await anon.get(`v1/products/${active.id}`)).status).toBe(200);
    const patched = await admin.api.patch(`v1/admin/products/${active.id}`, {
      status: 'INACTIVE',
    });
    expectEnvelope(patched, 200);
    expect((await anon.get(`v1/products/${active.id}`)).status).toBe(404);
  });

  test('only ADMIN can create products and inventory', async ({
    admin,
    anon,
    userA,
    userB,
  }) => {
    const product = await createProduct(admin.api);

    const attempts: [string, unknown][] = [
      ['v1/admin/products', { name: uniq('x') }],
      [
        'v1/admin/inventory-items',
        { productId: product.id, price: '1000', payload: { code: 'x' } },
      ],
    ];
    for (const [path, body] of attempts) {
      expect
        .soft((await anon.post(path, body)).status, `anon ${path}`)
        .toBe(401);
      expect
        .soft((await userA.api.post(path, body)).status, `user ${path}`)
        .toBe(403);
      expect
        .soft((await userB.api.post(path, body)).status, `second user ${path}`)
        .toBe(403);
    }
    expect(await inventoryStatuses(admin.api, product.id)).toEqual({});
  });

  test('product and account validation: warranty days, price, legacy fields', async ({
    admin,
  }) => {
    const product = await createProduct(admin.api);
    const base = {
      productId: product.id,
      payload: { code: uniq('c') },
      publicMetadata: PUBLIC_METADATA,
    };

    const negativeWarranty = await admin.api.post('v1/admin/products', {
      name: uniq('x'),
      warrantyDurationDays: -1,
    });
    expect.soft(negativeWarranty.status, 'negative warranty').toBe(400);

    const fractionalWarranty = await admin.api.patch(
      `v1/admin/products/${product.id}`,
      { warrantyDurationDays: 1.5 },
    );
    expect.soft(fractionalWarranty.status, 'fractional warranty').toBe(400);

    const clearWarranty = await admin.api.patch(
      `v1/admin/products/${product.id}`,
      { warrantyDurationDays: null },
    );
    expect(
      expectEnvelope(clearWarranty, 200).product.warrantyDurationDays,
    ).toBeNull();

    for (const price of ['-1', 'free', '', '1e3', '1.23456']) {
      const result = await admin.api.post('v1/admin/inventory-items', {
        ...base,
        price,
      });
      expect.soft(result.status, `price "${price}"`).toBe(400);
    }

    const missingPrice = await admin.api.post('v1/admin/inventory-items', base);
    expect.soft(missingPrice.status, 'missing price').toBe(400);

    const legacy = await admin.api.post('v1/admin/inventory-items', {
      ...base,
      price: '1000',
      productVariantId: randomId(),
    });
    expect
      .soft(legacy.status, 'productVariantId is no longer accepted')
      .toBe(400);

    expect(await inventoryStatuses(admin.api, product.id)).toEqual({});
  });

  test('inventory cannot be created for an unknown or inactive Kho', async ({
    admin,
  }) => {
    const product = await createProduct(admin.api, { status: 'INACTIVE' });
    const inactive = await admin.api.post('v1/admin/inventory-items', {
      productId: product.id,
      price: '1000',
      payload: { code: 'x' },
      publicMetadata: PUBLIC_METADATA,
    });
    expect(inactive.status).toBe(404);

    const unknown = await admin.api.post('v1/admin/inventory-items', {
      productId: randomId(),
      price: '1000',
      payload: { code: 'x' },
      publicMetadata: PUBLIC_METADATA,
    });
    expect(unknown.status).toBe(404);

    const missingPayload = await admin.api.post('v1/admin/inventory-items', {
      productId: product.id,
      price: '1000',
    });
    expect(missingPayload.status).toBe(400);
  });

  test('moving an account to another Kho or changing its price is blocked once it is held', async ({
    admin,
    userA,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 2 });
    const other = await createProduct(admin.api);
    const [first, second] = item.inventoryItemIds;

    // AVAILABLE: free to move and re-price.
    const moved = await admin.api.patch(`v1/admin/inventory-items/${first}`, {
      productId: other.id,
      price: '150000',
    });
    expect(expectEnvelope(moved, 200).inventoryItem).toMatchObject({
      productId: other.id,
      price: '150000.0000',
    });

    // RESERVED (QR checkout): price and Kho are frozen.
    expectEnvelope(
      await userA.api.post('v1/cart/items', { inventoryItemId: second }),
      201,
    );
    expectEnvelope(
      await userA.api.post(
        'v1/checkout/direct',
        { email: 'buyer@example.test', paymentMethod: 'SEPAY_DIRECT' },
        { headers: { 'Idempotency-Key': uniq('direct') } },
      ),
      201,
    );
    const frozen = await admin.api.patch(`v1/admin/inventory-items/${second}`, {
      price: '1',
    });
    expect(frozen.status).toBe(409);
    expect(frozen.body.errorCode).toBe('CONFLICT');
  });

  test('inventory status transitions are enforced', async ({ admin }) => {
    const product = await createProduct(admin.api);
    const created = await admin.api.post('v1/admin/inventory-items', {
      productId: product.id,
      price: '1000',
      payload: { code: uniq('c') },
      publicMetadata: PUBLIC_METADATA,
    });
    const id = expectEnvelope(created, 201).inventoryItem.id;

    const toSold = await admin.api.patch(`v1/admin/inventory-items/${id}`, {
      status: 'SOLD',
    });
    expect(toSold.status).toBe(400);

    const toVoid = await admin.api.patch(`v1/admin/inventory-items/${id}`, {
      status: 'VOID',
    });
    expectEnvelope(toVoid, 200);

    const backToAvailable = await admin.api.patch(
      `v1/admin/inventory-items/${id}`,
      { status: 'AVAILABLE' },
    );
    expect(backToAvailable.status).toBe(400);
  });
});
