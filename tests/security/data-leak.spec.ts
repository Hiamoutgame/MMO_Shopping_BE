import { test, expect } from '../fixtures/auth.fixture';
import { expectEnvelope, expectNoSensitiveFields } from '../helpers/api-client';
import { createSellableProduct } from '../helpers/test-data';

test.describe('Sensitive data exposure', () => {
  test('auth and admin account responses never contain password or token hashes', async ({
    admin,
    userA,
  }) => {
    expectNoSensitiveFields((await userA.api.get('v1/auth/me')).body);

    const list = await admin.api.get('v1/admin/accounts', {
      params: { search: userA.email },
    });
    const data = expectEnvelope(list, 200);
    expect(data.items.length).toBeGreaterThan(0);
    expectNoSensitiveFields(list.body);

    const one = await admin.api.get(`v1/admin/accounts/${userA.accountId}`);
    expectEnvelope(one, 200);
    expectNoSensitiveFields(one.body);
  });

  test('inventory payloads are never returned by admin or public catalog APIs', async ({
    admin,
    anon,
  }) => {
    const item = await createSellableProduct(admin.api, { stock: 1 });
    const secret = String(item.payloads[0].code);

    const list = await admin.api.get('v1/admin/inventory-items', {
      params: { productId: item.productId },
    });
    expectEnvelope(list, 200);
    expectNoSensitiveFields(list.body);
    expect(JSON.stringify(list.body)).not.toContain(secret);

    const one = await admin.api.get(
      `v1/admin/inventory-items/${item.inventoryItemIds[0]}`,
    );
    expectEnvelope(one, 200);
    expectNoSensitiveFields(one.body);
    expect(JSON.stringify(one.body)).not.toContain(secret);

    const product = await anon.get(`v1/products/${item.productId}`);
    expectEnvelope(product, 200);
    expect(JSON.stringify(product.body)).not.toContain(secret);

    const listings = await anon.get('v1/listings', {
      params: { productId: item.productId },
    });
    expect(expectEnvelope(listings, 200).items).toHaveLength(1);
    expect(JSON.stringify(listings.body)).not.toContain(secret);

    const listing = await anon.get(`v1/listings/${item.inventoryItemIds[0]}`);
    expectEnvelope(listing, 200);
    expect(JSON.stringify(listing.body)).not.toContain(secret);
  });
});
