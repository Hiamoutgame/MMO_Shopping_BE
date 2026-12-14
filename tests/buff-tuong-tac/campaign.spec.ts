import { createCipheriv, createHmac, randomBytes, randomInt } from 'node:crypto';
import { test, expect } from '../fixtures/auth.fixture';
import { unwrap, type ApiClient } from '../helpers/api-client';
import { loginAdmin } from '../helpers/auth';
import { dbQuery, setProductPricing } from '../helpers/db';
import {
  DAY,
  HOUR,
  createProduct,
  isoFromNow,
  randomId,
  uniq,
} from '../helpers/test-data';

/**
 * G. Buff Tương Tác campaigns (src/modules/buff-tuong-tac).
 * Legitimate setup always uses the admin token so the same specs keep working
 * once the controller is guarded.
 */
const campaignIds: string[] = [];

function campaignBody(productId: string, overrides: Record<string, unknown> = {}) {
  return {
    productId,
    name: uniq('campaign'),
    slug: uniq('campaign').replace(/_/g, '-'),
    buffType: 'VIEW',
    platform: 'tiktok',
    maxQuantityPerOrder: 10,
    startTime: isoFromNow(-HOUR),
    endTime: isoFromNow(DAY),
    ...overrides,
  };
}

/** `basePrice` is the price of one supporting account; null leaves it unset. */
async function createCampaign(
  admin: ApiClient,
  overrides: Record<string, unknown> = {},
  basePrice: string | null = '10000',
) {
  const product = await createProduct(admin);
  await setProductPricing(product.id, basePrice);
  const result = await admin.post(
    'v1/campaigns',
    campaignBody(product.id, overrides),
  );
  expect(result.status).toBe(201);
  const campaign = unwrap(result.body);
  campaignIds.push(campaign.id);
  return campaign as { id: string; slug: string; status: string; productId: string };
}

async function activeCampaign(
  admin: ApiClient,
  overrides: Record<string, unknown> = {},
  basePrice: string | null = '10000',
) {
  const campaign = await createCampaign(admin, overrides, basePrice);
  const activated = await admin.post(`v1/campaigns/${campaign.id}/activate`);
  expect([200, 201]).toContain(activated.status);
  expect(unwrap(activated.body).status).toBe('ACTIVE');
  return campaign;
}

async function campaignRow(id: string) {
  const [row] = await dbQuery<{
    status: string;
    max_quantity_per_order: number;
    deleted_at: Date | null;
    participants: string;
  }>(
    `SELECT c.status, c.max_quantity_per_order, c.deleted_at,
            (SELECT COUNT(*) FROM buff_requests p WHERE p.campaign_id = c.id) AS participants
     FROM chung_suc_campaigns c WHERE c.id = $1`,
    [id],
  );
  return row;
}

test.afterEach(async ({ anon }) => {
  const ids = campaignIds.splice(0);
  if (!ids.length) return;
  await dbQuery('DELETE FROM buff_requests WHERE campaign_id = ANY($1::uuid[])', [ids]);
  const admin = await loginAdmin(anon);
  for (const id of ids) {
    await admin.api.delete(`v1/campaigns/${id}`);
  }
});

test.describe('G. Campaign administration', () => {
  test('ADMIN creates, updates and runs a campaign; public can read it', async ({
    admin,
    anon,
  }) => {
    const campaign = await createCampaign(admin.api, { maxQuantityPerOrder: 5 });
    expect(campaign.status).toBe('DRAFT');

    expect((await anon.get(`v1/campaigns/${campaign.id}`)).status).toBe(404);
    expect((await anon.get(`v1/campaigns/by-slug/${campaign.slug}`)).status).toBe(404);
    const adminList = await admin.api.get('v1/admin/campaigns');
    expect(adminList.status).toBe(200);
    expect(unwrap(adminList.body)).toContainEqual(expect.objectContaining({
      id: campaign.id,
      status: 'DRAFT',
      maxQuantityPerOrder: 5,
    }));

    const updated = await admin.api.patch(`v1/campaigns/${campaign.id}`, {
      name: 'e2e renamed',
    });
    expect(updated.status).toBe(200);
    expect(unwrap(updated.body).name).toBe('e2e renamed');

    const activated = await admin.api.post(`v1/campaigns/${campaign.id}/activate`);
    expect(unwrap(activated.body).status).toBe('ACTIVE');
    const active = unwrap((await anon.get('v1/campaigns/active')).body) as any[];
    expect(active.map((entry) => entry.id)).not.toContain(campaign.id);
    const published = await anon.get(`v1/campaigns/by-slug/${campaign.slug}`);
    expect(published.status).toBe(200);
    expect(unwrap(published.body)).toMatchObject({
      id: campaign.id, maxQuantity: 5, inputType: 'QUANTITY',
    });
  });

  test('a campaign that has not started yet becomes UPCOMING, not ACTIVE', async ({
    admin,
  }) => {
    const campaign = await createCampaign(admin.api, {
      startTime: isoFromNow(HOUR),
      endTime: isoFromNow(DAY),
    });
    const activated = await admin.api.post(`v1/campaigns/${campaign.id}/activate`);
    expect(unwrap(activated.body).status).toBe('UPCOMING');
  });

  test('create validates target quantity, dates, product and slug', async ({
    admin,
  }) => {
    const product = await createProduct(admin.api);
    const attempts: [string, Record<string, unknown>][] = [
      ['maxQuantityPerOrder = 0', { maxQuantityPerOrder: 0 }],
      ['maxQuantityPerOrder < 0', { maxQuantityPerOrder: -5 }],
      ['start after end', { startTime: isoFromNow(DAY), endTime: isoFromNow(HOUR) }],
      ['start equals end', { startTime: '2030-01-01T00:00:00.000Z', endTime: '2030-01-01T00:00:00.000Z' }],
    ];
    for (const [label, overrides] of attempts) {
      const body = campaignBody(product.id, overrides);
      const result = await admin.api.post('v1/campaigns', body);
      expect.soft(result.status, label).toBe(400);
      if (result.status < 300) campaignIds.push(unwrap(result.body).id);
    }

    const missingProduct = await admin.api.post(
      'v1/campaigns',
      campaignBody(randomId()),
    );
    expect(missingProduct.status).toBe(404);

    const existing = await createCampaign(admin.api);
    const duplicate = await admin.api.post(
      'v1/campaigns',
      campaignBody(product.id, { slug: existing.slug }),
    );
    expect([400, 409]).toContain(duplicate.status);
  });

  test('BUG-005: create/update reject malformed and non-writable fields', async ({
    admin,
  }) => {
    const product = await createProduct(admin.api);
    const malformed: [string, Record<string, unknown>][] = [
      ['unknown field', { hacked: true }],
      ['maxQuantityPerOrder as string', { maxQuantityPerOrder: '10' }],
      ['maxQuantityPerOrder fractional', { maxQuantityPerOrder: 2.5 }],
      ['non ISO dates', { startTime: 'aaa', endTime: 'zzz' }],
      ['empty name', { name: '' }],
    ];
    for (const [label, overrides] of malformed) {
      const result = await admin.api.post(
        'v1/campaigns',
        campaignBody(product.id, overrides),
      );
      expect.soft(result.status, `create: ${label}`).toBe(400);
      if (result.status < 300) campaignIds.push(unwrap(result.body).id);
    }

    // Mass assignment through PATCH.
    const campaign = await activeCampaign(admin.api, { maxQuantityPerOrder: 10 });
    const patches: [string, Record<string, unknown>][] = [
      ['currentQuantity', { currentQuantity: 9999 }],
      ['maxQuantityPerOrder = 0', { maxQuantityPerOrder: 0 }],
      ['status COMPLETED', { status: 'COMPLETED' }],
      ['productId', { productId: randomId() }],
      ['end before existing start', { endTime: isoFromNow(-DAY) }],
    ];
    for (const [label, body] of patches) {
      const result = await admin.api.patch(`v1/campaigns/${campaign.id}`, body);
      expect.soft(result.status, `patch: ${label}`).toBe(400);
    }
    const row = await campaignRow(campaign.id);
    expect.soft(row.status, 'status only changes through lifecycle endpoints').toBe('ACTIVE');
    expect.soft(row.max_quantity_per_order).toBe(10);
  });

  test('BUG-002: anonymous users cannot create a campaign', async ({
    admin,
    anon,
  }) => {
    const product = await createProduct(admin.api);
    const result = await anon.post('v1/campaigns', campaignBody(product.id));
    if (result.status < 300) campaignIds.push(unwrap(result.body).id);
    expect(result.status).toBe(401);
  });

  // Role SELLER đã ngừng (docs/changes/seller-role-disabled-2026-10-23.md):
  // không tạo được account SELLER mới, seller cũ có quyền như USER.
  test('BUG-002: USER cannot create a campaign', async ({ admin, userA }) => {
    const product = await createProduct(admin.api);
    const result = await userA.api.post(
      'v1/campaigns',
      campaignBody(product.id),
    );
    if (result.status < 300) campaignIds.push(unwrap(result.body).id);
    expect(result.status).toBe(403);
  });

  test('BUG-002: anonymous users cannot update, run or delete a campaign', async ({
    admin,
    anon,
  }) => {
    const campaign = await createCampaign(admin.api);
    const id = campaign.id;

    expect
      .soft((await anon.patch(`v1/campaigns/${id}`, { name: 'pwned' })).status, 'update')
      .toBe(401);
    for (const action of ['activate', 'pause', 'end', 'close']) {
      expect.soft((await anon.post(`v1/campaigns/${id}/${action}`)).status, action).toBe(401);
    }
    expect.soft((await anon.delete(`v1/campaigns/${id}`)).status, 'delete').toBe(401);

    const row = await campaignRow(id);
    expect.soft(row.status, 'status untouched').toBe('DRAFT');
    expect.soft(row.deleted_at, 'not deleted').toBeNull();
  });

  test('BUG-002: USER cannot update, run or delete a campaign', async ({
    admin,
    userA,
  }) => {
    const campaign = await createCampaign(admin.api);
    const id = campaign.id;

    expect
      .soft((await userA.api.patch(`v1/campaigns/${id}`, { name: 'pwned' })).status, 'update')
      .toBe(403);
    for (const action of ['activate', 'pause', 'end', 'close']) {
      expect
        .soft((await userA.api.post(`v1/campaigns/${id}/${action}`)).status, action)
        .toBe(403);
    }
    expect.soft((await userA.api.delete(`v1/campaigns/${id}`)).status, 'delete').toBe(403);

    const row = await campaignRow(id);
    expect.soft(row.status).toBe('DRAFT');
    expect.soft(row.deleted_at).toBeNull();
  });

  test('BUG-015: lifecycle transitions are validated', async ({ admin }) => {
    // COMPLETED campaign must stay completed. Nothing sets COMPLETED through the
    // API any more, so put the campaign there directly.
    const completed = await activeCampaign(admin.api);
    await dbQuery(
      "UPDATE chung_suc_campaigns SET status = 'COMPLETED' WHERE id = $1",
      [completed.id],
    );
    for (const action of ['activate', 'pause']) {
      const result = await admin.api.post(`v1/campaigns/${completed.id}/${action}`);
      expect.soft(result.status, `COMPLETED -> ${action}`).toBe(400);
    }
    expect.soft((await campaignRow(completed.id)).status).toBe('COMPLETED');

    // CLOSED is terminal.
    const closed = await activeCampaign(admin.api);
    expect([200, 201]).toContain(
      (await admin.api.post(`v1/campaigns/${closed.id}/close`)).status,
    );
    const reopen = await admin.api.post(`v1/campaigns/${closed.id}/activate`);
    expect.soft(reopen.status, 'CLOSED -> activate').toBe(400);
    expect.soft((await campaignRow(closed.id)).status).toBe('CLOSED');

    // A DRAFT campaign cannot be paused.
    const draft = await createCampaign(admin.api);
    const pause = await admin.api.post(`v1/campaigns/${draft.id}/pause`);
    expect.soft(pause.status, 'DRAFT -> pause').toBe(400);
  });
});

test.describe('G. Buff request API with the provider disabled', () => {
  const targetAccount = 'https://www.tiktok.com/@fixture/video/123456';
  const path = (id: string) => `v1/buff-tuong-tac/campaigns/${id}/requests`;

  test('requires login and validates the new request contract', async ({ anon, userA }) => {
    const id = randomId();
    const valid = { targetAccount, requestedQuantity: 2 };
    expect((await anon.post(path(id), valid)).status).toBe(401);

    for (const body of [
      { targetAccount, inviteCode: 'old', quantity: 2 },
      { targetAccount: 'not-a-url', requestedQuantity: 2 },
      { targetAccount, requestedQuantity: 0 },
      { targetAccount, requestedQuantity: '2' },
      { targetAccount, comments: [] },
    ]) {
      expect.soft((await userA.api.post(path(id), body)).status).toBe(400);
    }
  });

  test('reports an unavailable provider for quantity and comment requests', async ({ admin, userA }) => {
    test.skip(Boolean(process.env.TANG_TUONG_TAC_API_KEY), 'This test requires the provider to be disabled.');
    const campaign = await activeCampaign(admin.api);
    for (const body of [
      { targetAccount, requestedQuantity: 2 },
      { targetAccount, comments: ['Fixture comment'] },
    ]) {
      const result = await userA.api.post(path(campaign.id), body);
      expect(result.status).toBe(503);
      expect(result.body.message).toContain('Vui lòng thử lại sau.');
    }
    expect(Number((await campaignRow(campaign.id)).participants)).toBe(0);
  });

  test('published packages expose both input modes and omit provider configuration', async ({ admin, anon }) => {
    const quantity = await activeCampaign(admin.api);
    const comments = await activeCampaign(admin.api, { buffType: 'COMMENT' });
    await dbQuery(
      `UPDATE chung_suc_campaigns
       SET external_service_id = $1, external_service_type = 'Default',
           external_min_quantity = 2, external_max_quantity = 8 WHERE id = $2`,
      [randomInt(1_000_000, 2_000_000), quantity.id],
    );
    await dbQuery(
      `UPDATE chung_suc_campaigns
       SET external_service_id = $1, external_service_type = 'Custom Comments',
           external_min_quantity = 1, external_max_quantity = 5 WHERE id = $2`,
      [randomInt(2_000_000, 3_000_000), comments.id],
    );
    const result = await anon.get('v1/campaigns/active');
    expect(result.status).toBe(200);
    const list = unwrap<Record<string, unknown>[]>(result.body);
    for (const [id, inputType, minQuantity, maxQuantity] of [
      [quantity.id, 'QUANTITY', 2, 8],
      [comments.id, 'COMMENTS', 1, 5],
    ] as const) {
      const entry = list.find((item) => item.id === id);
      expect(entry).toMatchObject({ inputType, minQuantity, maxQuantity });
      expect(entry).not.toHaveProperty('externalServiceId');
      expect(entry).not.toHaveProperty('externalServiceType');
    }
  });

  test('reads and cancels only owned requests and masks the target', async ({ admin, anon, userA, userB }) => {
    const campaign = await activeCampaign(admin.api);
    const secret = process.env.INVENTORY_ENCRYPTION_KEY;
    if (!secret) throw new Error('Missing inventory key for the encrypted fixture');
    const key = createHmac('sha256', secret).update('inventory').digest();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([cipher.update(JSON.stringify(targetAccount)), cipher.final()]);
    const encrypted = ['v1', ...[iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString('base64'))].join(':');
    const [{ id }] = await dbQuery<{ id: string }>(
      `INSERT INTO buff_requests
         (campaign_id, account_id, encrypted_target, target_account_hash,
          requested_quantity, unit_price, external_order_id)
       VALUES ($1, $2, $3, $4, 2, 1000, $5) RETURNING id`,
      [campaign.id, userA.accountId, encrypted, randomBytes(32).toString('hex'), randomId()],
    );
    const detail = `v1/buff-tuong-tac/requests/${id}`;
    const cancel = `v1/campaigns/requests/${id}/cancel`;
    expect((await anon.get(detail)).status).toBe(401);
    expect((await userB.api.get(detail)).status).toBe(404);
    expect((await userB.api.post(cancel)).status).toBe(404);
    expect(unwrap((await userB.api.get(path(campaign.id))).body)).toEqual([]);

    const own = await userA.api.get(detail);
    expect(own.status).toBe(200);
    expect(unwrap(own.body)).toMatchObject({
      id, requestedQuantity: 2, status: 'PENDING', targetMasked: expect.stringMatching(/3456$/),
    });
    expect(JSON.stringify(own.body)).not.toContain(targetAccount);
    for (const field of ['externalOrderId', 'encryptedTarget', 'targetAccountHash', 'accountId']) {
      expect(unwrap(own.body)).not.toHaveProperty(field);
    }
    const cancelled = await userA.api.post(cancel);
    expect(cancelled.status).toBe(201);
    expect(unwrap(cancelled.body)).toMatchObject({ id, status: 'CANCELLED' });
    expect((await userA.api.post(cancel)).status).toBe(409);
  });
});
