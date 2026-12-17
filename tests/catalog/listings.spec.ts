import { test, expect } from '../fixtures/auth.fixture';
import { expectEnvelope, expectNoSensitiveFields } from '../helpers/api-client';
import { dbQuery } from '../helpers/db';
import {
  addToCart,
  checkout,
  createInventory,
  createProduct,
  createSellableProduct,
  idempotencyKey,
  randomId,
  uniq,
} from '../helpers/test-data';
import { fundWallet } from '../helpers/wallet';

/**
 * Spec 008 US1 (REQ-02): the public grid lists one cell per sellable TikTok
 * account and never exposes the cost price or the encrypted login payload.
 */
test.describe('Public listings grid', () => {
  test('lists AVAILABLE accounts with public fields only', async ({
    admin,
    anon,
  }) => {
    const product = await createProduct(admin.api, {
      warrantyDurationDays: 7,
    });
    const created = await createInventory(admin.api, product.id, 2, {
      price: '120000',
      costPrice: '45000',
    });

    const result = await anon.get('v1/listings', {
      params: { productId: product.id },
    });
    const data = expectEnvelope(result, 200);
    expect(data).toMatchObject({ total: 2, page: 1, pageSize: 20 });
    expect(data.items.map((cell: any) => cell.id).sort()).toEqual(
      [...created.ids].sort(),
    );
    for (const cell of data.items) {
      expect(cell).toMatchObject({
        productId: product.id,
        price: '120000.0000',
        warrantyDurationDays: 7,
      });
      expect(cell.publicMetadata).toMatchObject({
        followerCount: expect.any(Number),
        videoCount: expect.any(Number),
        niche: expect.any(String),
      });
    }

    // Never leaks cost price, payload or ownership fields.
    const serialized = JSON.stringify(result.body);
    for (const key of [
      'costPrice',
      'cost_price',
      'payload',
      'encryptedPayload',
      'encrypted_payload',
      'orderItemId',
      'status',
    ]) {
      expect(serialized, `listing leaks ${key}`).not.toContain(`"${key}"`);
    }
    for (const payload of created.payloads) {
      expect(serialized).not.toContain(String(payload.code));
    }
    expectNoSensitiveFields(result.body);
  });

  test('GET /listings/:id returns one public cell and no secrets', async ({
    admin,
    anon,
  }) => {
    const item = await createSellableProduct(admin.api, {
      stock: 1,
      price: '99000',
    });
    const [id] = item.inventoryItemIds;

    const result = await anon.get(`v1/listings/${id}`);
    const listing = expectEnvelope(result, 200).listing;
    expect(listing).toMatchObject({
      id,
      productId: item.productId,
      price: '99000.0000',
    });
    expect(JSON.stringify(result.body)).not.toContain('costPrice');
    expect(JSON.stringify(result.body)).not.toContain(
      String(item.payloads[0].code),
    );

    expect((await anon.get(`v1/listings/${randomId()}`)).status).toBe(404);
    expect((await anon.get('v1/listings/not-a-uuid')).status).toBe(400);
  });

  test('hides RESERVED, SOLD, price-0 and Buff accounts and non-ACTIVE Kho', async ({
    admin,
    anon,
    userA,
    userB,
  }) => {
    const product = await createProduct(admin.api);
    const sellable = await createInventory(admin.api, product.id, 4, {
      price: '100000',
    });
    const [visible, toReserve, toSell, toVoid] = sellable.ids;
    const free = await createInventory(admin.api, product.id, 1, {
      price: '0',
    });
    const noImage = await createInventory(admin.api, product.id, 1, {
      price: '100000',
      previewImages: [],
    });

    // SOLD: wallet checkout.
    await fundWallet(anon, userA.api, '100000');
    await addToCart(userA.api, toSell);
    expectEnvelope(await checkout(userA.api), 201);

    // RESERVED: QR (direct) checkout holds the account for the buyer.
    await addToCart(userB.api, toReserve);
    expectEnvelope(
      await userB.api.post(
        'v1/checkout/direct',
        { email: 'buyer@example.test', paymentMethod: 'SEPAY_DIRECT' },
        { headers: { 'Idempotency-Key': idempotencyKey('direct') } },
      ),
      201,
    );

    // VOID.
    expectEnvelope(
      await admin.api.patch(`v1/admin/inventory-items/${toVoid}`, {
        status: 'VOID',
      }),
      200,
    );

    // Buff Kho: an account whose Kho slug starts with `buff-`.
    const buffProduct = await createProduct(admin.api, {
      slug: `buff-${uniq('listing').replace(/_/g, '-')}`,
    });
    const buffItem = await createInventory(admin.api, product.id, 1, {
      price: '100000',
    });
    await dbQuery('UPDATE inventory_items SET product_id = $1 WHERE id = $2', [
      buffProduct.id,
      buffItem.ids[0],
    ]);

    const ids = (items: any[]) => items.map((cell) => cell.id);
    const grid = expectEnvelope(
      await anon.get('v1/listings', { params: { productId: product.id } }),
      200,
    );
    expect(ids(grid.items)).toEqual([visible]);
    expect(grid.total).toBe(1);
    for (const hidden of [
      toReserve,
      toSell,
      toVoid,
      free.ids[0],
      noImage.ids[0],
    ]) {
      expect(ids(grid.items)).not.toContain(hidden);
      expect((await anon.get(`v1/listings/${hidden}`)).status).toBe(404);
    }

    // Uploading a preview image makes the draft account appear on the public grid.
    // A complete, decodable 1x1 PNG: Cloudinary rejects a bare signature.
    const png1x1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );
    const uploadRes = await admin.api.post(
      `v1/admin/inventory-items/${noImage.ids[0]}/images`,
      undefined,
      {
        multipart: {
          files: {
            name: 'profile.png',
            mimeType: 'image/png',
            buffer: png1x1,
          },
        },
      },
    );
    const uploaded = expectEnvelope(uploadRes, 201);
    expect(uploaded.inventoryItemId).toBe(noImage.ids[0]);
    expect(uploaded.previewImages).toHaveLength(1);
    const afterUpload = expectEnvelope(
      await anon.get(`v1/listings/${noImage.ids[0]}`),
      200,
    );
    expect(afterUpload.listing.previewImages).toEqual(uploaded.previewImages);

    // The Buff Kho exposes nothing, neither on the list nor by id.
    const buffGrid = expectEnvelope(
      await anon.get('v1/listings', { params: { productId: buffProduct.id } }),
      200,
    );
    expect(buffGrid.items).toEqual([]);
    expect((await anon.get(`v1/listings/${buffItem.ids[0]}`)).status).toBe(404);

    // Kho no longer ACTIVE: its accounts leave the grid.
    expectEnvelope(
      await admin.api.patch(`v1/admin/products/${product.id}`, {
        status: 'INACTIVE',
      }),
      200,
    );
    const inactive = expectEnvelope(
      await anon.get('v1/listings', { params: { productId: product.id } }),
      200,
    );
    expect(inactive.items).toEqual([]);
    expect((await anon.get(`v1/listings/${visible}`)).status).toBe(404);
  });

  test('price filter and sorting', async ({ admin, anon }) => {
    const product = await createProduct(admin.api);
    const cheap = await createInventory(admin.api, product.id, 1, {
      price: '50000',
    });
    const mid = await createInventory(admin.api, product.id, 1, {
      price: '100000',
    });
    const dear = await createInventory(admin.api, product.id, 1, {
      price: '150000',
    });
    const base = { productId: product.id };
    const ids = (data: any) => data.items.map((cell: any) => cell.id);

    const asc = expectEnvelope(
      await anon.get('v1/listings', { params: { ...base, sort: 'price_asc' } }),
      200,
    );
    expect(ids(asc)).toEqual([cheap.ids[0], mid.ids[0], dear.ids[0]]);

    const desc = expectEnvelope(
      await anon.get('v1/listings', {
        params: { ...base, sort: 'price_desc' },
      }),
      200,
    );
    expect(ids(desc)).toEqual([dear.ids[0], mid.ids[0], cheap.ids[0]]);

    const ranged = expectEnvelope(
      await anon.get('v1/listings', {
        params: { ...base, minPrice: '60000', maxPrice: '100000' },
      }),
      200,
    );
    expect(ids(ranged)).toEqual([mid.ids[0]]);

    const paged = expectEnvelope(
      await anon.get('v1/listings', {
        params: { ...base, sort: 'price_asc', page: 2, pageSize: 2 },
      }),
      200,
    );
    expect(ids(paged)).toEqual([dear.ids[0]]);
    expect(paged).toMatchObject({ total: 3, totalPages: 2, pageSize: 2 });
  });

  test('invalid query parameters are rejected', async ({ anon }) => {
    const bad: Record<string, string | number | boolean>[] = [
      { productId: 'not-a-uuid' },
      { categoryId: 'not-a-uuid' },
      { pageSize: 101 },
      { page: 0 },
      { sort: 'cheapest' },
      { minPrice: '-1' },
      { minPrice: '200', maxPrice: '100' },
      { unknown: 'x' },
    ];
    for (const params of bad) {
      const result = await anon.get('v1/listings', { params });
      expect.soft(result.status, JSON.stringify(params)).toBe(400);
    }
  });
});
