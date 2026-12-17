import { test, expect } from '../fixtures/auth.fixture';
import { decodeJwt, nowSeconds, signJwt } from '../helpers/auth';
import { uniq } from '../helpers/test-data';

/**
 * BUG-006: an admin token must stop working on admin mutations once its auth
 * session is revoked, and a validly signed token without a sessionId must never
 * be accepted. Moved here from the retired seasons suite (seasons were removed
 * in migration 1796800000000); the check now runs on admin catalog mutations.
 */
function productBody() {
  const slug = uniq('session').replace(/_/g, '-');
  return { name: uniq('session'), slug, status: 'ACTIVE' };
}

test.describe('H. Session revocation on admin mutations', () => {
  test('BUG-006: a logged-out admin token is rejected on admin mutations', async ({
    admin,
  }) => {
    const created = await admin.api.post('v1/admin/products', productBody());
    expect(created.status).toBe(201);
    const productId = created.body.data.product.id as string;

    expect((await admin.api.post('v1/auth/logout', {})).status).toBe(201);
    expect((await admin.api.get('v1/auth/me')).status).toBe(401);

    expect
      .soft(
        (await admin.api.post('v1/admin/products', productBody())).status,
        'create',
      )
      .toBe(401);
    expect
      .soft(
        (
          await admin.api.patch(`v1/admin/products/${productId}`, {
            name: uniq('pwn'),
          })
        ).status,
        'update',
      )
      .toBe(401);
    expect
      .soft(
        (
          await admin.api.post('v1/admin/inventory-items', {
            productId,
            price: '1000',
            payload: { code: uniq('c') },
            publicMetadata: { followerCount: 1, videoCount: 1, niche: 'e2e' },
          })
        ).status,
        'create inventory item',
      )
      .toBe(401);
  });

  test('BUG-006: a signed token without sessionId is rejected on admin mutations', async ({
    admin,
    anon,
  }) => {
    const { sessionId: _sessionId, ...claims } = decodeJwt(admin.accessToken);
    const sessionless = anon.as(
      signJwt({ ...claims, exp: nowSeconds() + 600 }),
    );

    expect((await sessionless.get('v1/auth/me')).status).toBe(401);
    expect(
      (await sessionless.post('v1/admin/products', productBody())).status,
    ).toBe(401);
  });
});
