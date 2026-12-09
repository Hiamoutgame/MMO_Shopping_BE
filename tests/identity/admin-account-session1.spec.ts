import { test, expect } from '../fixtures/auth.fixture';
import {
  expectEnvelope,
  expectErrorEnvelope,
  expectNoSensitiveFields,
} from '../helpers/api-client';
import { decodeJwt, createAccountWithRole, login, newPassword, nowSeconds, signJwt } from '../helpers/auth';
import { dbQuery } from '../helpers/db';
import { DAY, idempotencyKey, isoFromNow, uniq, uniqEmail } from '../helpers/test-data';

test.describe('Session 1 · Admin accounts, seller retirement, concurrency & redaction', () => {
  test('retired /api/v1/sellers/* returns 410 FEATURE_RETIRED for guest, USER, and ADMIN', async ({
    anon,
    userA,
    admin,
  }) => {
    const paths = [
      ['GET', 'v1/sellers'],
      ['GET', 'v1/sellers/profiles'],
      ['POST', 'v1/sellers/profiles'],
      ['PATCH', 'v1/sellers/profiles/any-id'],
      ['DELETE', 'v1/sellers/profiles/any-id'],
    ] as const;

    for (const caller of [anon, userA.api, admin.api]) {
      for (const [method, path] of paths) {
        const res = await caller.call(method, path, { data: {} });
        expectErrorEnvelope(res, 410, 'FEATURE_RETIRED');
      }
    }
  });

  test('admin roles list exposes only ADMIN and USER; SELLER assignment is rejected', async ({
    admin,
  }) => {
    const rolesRes = await admin.api.get('v1/admin/roles');
    const rolesData = expectEnvelope(rolesRes, 200);
    const codes = rolesData.roles.map((r: { code: string }) => r.code).sort();
    expect(codes).toEqual(['ADMIN', 'USER']);

    const badCreate = await admin.api.post('v1/admin/accounts', {
      email: uniqEmail('badrole'),
      password: newPassword(),
      roleCode: 'SELLER',
    });
    expect(badCreate.status).toBe(400);

    const badCustom = await admin.api.post('v1/admin/accounts', {
      email: uniqEmail('customrole'),
      password: newPassword(),
      roleCode: 'SUPER_OWNER',
    });
    expect(badCustom.status).toBe(400);
  });

  test('admin accounts search, role/status filters, pagination and UUID validation', async ({
    admin,
    userA,
  }) => {
    const searchRes = await admin.api.get('v1/admin/accounts', {
      params: { search: userA.email, role: 'USER', status: 'ACTIVE', page: 1, pageSize: 10 },
    });
    const pageData = expectEnvelope(searchRes, 200);
    expect(pageData.items.some((item: { id: string }) => item.id === userA.accountId)).toBe(true);
    expect(pageData.page).toBe(1);
    expect(pageData.pageSize).toBe(10);
    expectNoSensitiveFields(searchRes.body);

    const badPageSize = await admin.api.get('v1/admin/accounts', {
      params: { pageSize: 1000 },
    });
    expect(badPageSize.status).toBe(400);

    const badUuid = await admin.api.get('v1/admin/accounts/not-a-uuid');
    expect(badUuid.status).toBe(400);
  });

  test('revoking sessions, suspending, changing role, or deleting invalidates active tokens', async ({
    anon,
    admin,
  }) => {
    const target = await createAccountWithRole(anon, admin.api, 'USER');
    expect((await target.api.get('v1/auth/me')).status).toBe(200);

    // 1. Explicit admin revoke-sessions
    const revokeRes = await admin.api.post(
      `v1/admin/accounts/${target.accountId}/revoke-sessions`,
      {},
    );
    expect(expectEnvelope(revokeRes, 201).revokedCount).toBeGreaterThanOrEqual(1);
    expect((await target.api.get('v1/auth/me')).status).toBe(401);
    expect(
      (await anon.post('v1/auth/refresh', { refreshToken: target.refreshToken })).status,
    ).toBe(401);

    // 2. Re-login then suspend -> existing session must immediately be rejected
    const relogged = await login(anon, target.email, target.password);
    expect((await relogged.api.get('v1/auth/me')).status).toBe(200);

    const suspendRes = await admin.api.patch(`v1/admin/accounts/${target.accountId}`, {
      status: 'SUSPENDED',
    });
    expectEnvelope(suspendRes, 200);
    expect((await relogged.api.get('v1/auth/me')).status).toBe(401);
    expect(
      (await anon.post('v1/auth/refresh', { refreshToken: relogged.refreshToken })).status,
    ).toBe(401);

    // 3. Re-activate, re-login, then change role -> old session revoked
    expectEnvelope(
      await admin.api.patch(`v1/admin/accounts/${target.accountId}`, {
        status: 'ACTIVE',
      }),
      200,
    );
    const activeAgain = await login(anon, target.email, target.password);
    expectEnvelope(
      await admin.api.patch(`v1/admin/accounts/${target.accountId}`, {
        roleCode: 'ADMIN',
      }),
      200,
    );
    expect((await activeAgain.api.get('v1/auth/me')).status).toBe(401);

    // 4. Re-login as promoted admin, then soft-delete -> session revoked
    const asPromoted = await login(anon, target.email, target.password);
    expect((await asPromoted.api.get('v1/auth/me')).status).toBe(200);
    expectEnvelope(await admin.api.delete(`v1/admin/accounts/${target.accountId}`), 200);
    expect((await asPromoted.api.get('v1/auth/me')).status).toBe(401);
  });

  test('two admins concurrently demoting the two last active admins leave at least one active ADMIN', async ({
    anon,
    admin,
  }) => {
    const admin2 = await createAccountWithRole(anon, admin.api, 'ADMIN');

    try {
      const [res1, res2] = await Promise.all([
        admin2.api.patch(`v1/admin/accounts/${admin.accountId}`, {
          roleCode: 'USER',
        }),
        admin.api.patch(`v1/admin/accounts/${admin2.accountId}`, {
          roleCode: 'USER',
        }),
      ]);

      const statuses = [res1.status, res2.status].sort((a, b) => a - b);
      expect(statuses).toEqual([200, 409]);

      const failed = res1.status === 409 ? res1 : res2;
      expectErrorEnvelope(failed, 409, 'LAST_ACTIVE_ADMIN');

      const [activeCount] = await dbQuery<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt
         FROM accounts a
         JOIN roles r ON r.id = a.role_id
         WHERE r.code = 'ADMIN' AND a.status = 'ACTIVE' AND a.deleted_at IS NULL`,
      );
      expect(Number(activeCount.cnt)).toBeGreaterThanOrEqual(1);
    } finally {
      // Restore seeded admin as ADMIN/ACTIVE and remove test admin2.
      await dbQuery(
        `UPDATE accounts
         SET role_id = (SELECT id FROM roles WHERE code = 'ADMIN'),
             status = 'ACTIVE',
             deleted_at = NULL
         WHERE id = $1`,
        [admin.accountId],
      );
      await dbQuery(`UPDATE accounts SET deleted_at = now() WHERE id = $1`, [
        admin2.accountId,
      ]);
    }
  });

  test('analytics endpoints enforce ADMIN RBAC', async ({
    anon,
    userA,
    admin,
  }) => {
    expect((await anon.get('v1/analytics/profit-summary')).status).toBe(401);
    expect((await userA.api.get('v1/analytics/profit-summary')).status).toBe(403);
    expect((await admin.api.get('v1/analytics/profit-summary')).status).toBe(200);
  });

  test('concurrent requests with the same Idempotency-Key do not abort PG transaction or duplicate records', async ({
    userA,
  }) => {
    const key = idempotencyKey('s1-idem-race');
    const [res1, res2] = await Promise.all([
      userA.api.post(
        'v1/deposits',
        { amount: '50000' },
        { headers: { 'Idempotency-Key': key } },
      ),
      userA.api.post(
        'v1/deposits',
        { amount: '50000' },
        { headers: { 'Idempotency-Key': key } },
      ),
    ]);

    expect([res1.status, res2.status]).toEqual([201, 201]);
    const tx1 = expectEnvelope(res1, 201).paymentTransaction;
    const tx2 = expectEnvelope(res2, 201).paymentTransaction;
    expect(tx1.id).toBe(tx2.id);

    const rows = await dbQuery<{ cnt: string }>(
      `SELECT COUNT(*) AS cnt FROM payment_transactions WHERE account_id = $1 AND id = $2`,
      [userA.accountId, tx1.id],
    );
    expect(Number(rows[0].cnt)).toBe(1);
  });

  test('seasons mutations reject logged-out admin tokens and sessionless JWTs (BUG-006)', async ({
    anon,
    admin,
  }) => {
    // Create a second admin so logging out does not affect other tests' admin token.
    const admin2 = await createAccountWithRole(anon, admin.api, 'ADMIN');
    const slug = uniq('s1-season').replace(/_/g, '-');
    const seasonPayload = {
      name: uniq('s1-season'),
      slug,
      description: 'session check',
      startDate: isoFromNow(-DAY),
      endDate: isoFromNow(DAY),
    };

    try {
      const created = await admin2.api.post('v1/seasons', seasonPayload);
      expect(created.status).toBe(201);
      const seasonId = (created.body.data ?? created.body).id;

      // Sessionless JWT (no sessionId claim) must be rejected with 401.
      const { sessionId: _sid, ...claims } = decodeJwt(admin2.accessToken);
      const sessionless = anon.as(
        signJwt({ ...claims, exp: nowSeconds() + 600 }),
      );
      expect(
        (await sessionless.patch(`v1/seasons/${seasonId}`, { description: 'x' })).status,
      ).toBe(401);

      // Revoked session (after logout) must be rejected with 401.
      expect((await admin2.api.post('v1/auth/logout', {})).status).toBe(201);
      expect(
        (await admin2.api.patch(`v1/seasons/${seasonId}`, { description: 'x' })).status,
      ).toBe(401);
    } finally {
      await dbQuery(`DELETE FROM seasons WHERE slug = $1`, [slug]);
      await dbQuery(`UPDATE accounts SET deleted_at = now() WHERE id = $1`, [
        admin2.accountId,
      ]);
    }
  });
});
