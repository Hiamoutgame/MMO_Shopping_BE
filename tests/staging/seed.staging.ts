import { writeFileSync } from 'fs';
import path from 'path';
import { expect, test } from '@playwright/test';
import { ApiClient, expectEnvelope } from '../helpers/api-client';
import { loginAdmin, login, registerUser, type Session } from '../helpers/auth';
import { fundWallet } from '../helpers/wallet';
import { HOUR, isoFromNow } from '../helpers/test-data';

/**
 * K0a seed (docs/ke-hoach-kinh-doanh.md, section 6): one Kho with accounts
 * A–D sold at 100.000đ, Kho E outside the voucher scope at 50.000đ, a 10%
 * voucher with one use for B's product, and users U1/U2 holding 300.000đ each.
 * Runs only through `npm run staging:seed`, which enforces the local staging DB.
 * Refuses to run twice: reset with `npm run staging:reset`.
 */
const SEED_FILE = path.resolve(__dirname, '..', '..', '.env.staging.seed');
const MAIN_SLUG = 'k0a-tiktok-10k-20k';
const WALLET = '300000';

const ACCOUNTS = [
  { key: 'A', cost: '60000', followers: 12000, niche: 'Du lịch' },
  { key: 'B', cost: '80000', followers: 18500, niche: 'Ẩm thực' },
  { key: 'C', cost: null, followers: 10500, niche: 'Giải trí' },
  { key: 'D', cost: '0', followers: 15000, niche: 'Thời trang' },
] as const;

async function createItem(
  admin: ApiClient,
  productId: string,
  price: string,
  key: string,
  costPrice: string | null,
  followerCount: number,
  niche: string,
): Promise<string> {
  const result = await admin.post('v1/admin/inventory-items', {
    productId,
    price,
    // Test marker only: never a real login.
    payload: {
      username: `k0a_${key.toLowerCase()}`,
      password: `staging-only-${key}`,
    },
    previewImages: [
      `https://cdn.example.com/k0a/account-${key.toLowerCase()}.webp`,
    ],
    publicMetadata: { followerCount, videoCount: 40, niche },
    ...(costPrice === null ? {} : { costPrice }),
  });
  return expectEnvelope(result, 201).inventoryItem.id as string;
}

async function createUser(anon: ApiClient, label: string): Promise<Session> {
  const session = await registerUser(anon, label);
  await fundWallet(anon, session.api, WALLET);
  // Re-login to prove the stored credentials work for manual testing.
  return login(anon, session.email, session.password);
}

test('seed K0a staging data', async ({ request }) => {
  expect(process.env.NODE_ENV, 'run through npm run staging:seed').toBe(
    'staging',
  );
  const anon = new ApiClient(request);
  const admin = (await loginAdmin(anon)).api;

  const existing = expectEnvelope(
    await admin.get('v1/admin/products', {
      params: { search: MAIN_SLUG, pageSize: 10 },
    }),
    200,
  );
  const already = (existing.items as { slug: string }[]).some(
    (p) => p.slug === MAIN_SLUG,
  );
  expect(
    already,
    'staging already seeded; run npm run staging:reset first',
  ).toBe(false);

  const main = expectEnvelope(
    await admin.post('v1/admin/products', {
      name: 'TikTok K0a 10K–20K followers',
      slug: MAIN_SLUG,
      status: 'ACTIVE',
      warrantyDurationDays: 7,
    }),
    201,
  ).product;

  // Created in order so A is the oldest AVAILABLE item.
  const ids: Record<string, string> = {};
  for (const account of ACCOUNTS) {
    ids[account.key] = await createItem(
      admin,
      main.id,
      '100000',
      account.key,
      account.cost,
      account.followers,
      account.niche,
    );
  }

  const other = expectEnvelope(
    await admin.post('v1/admin/products', {
      name: 'TikTok K0a ngoài phạm vi mã',
      slug: 'k0a-tiktok-e',
      status: 'ACTIVE',
      warrantyDurationDays: 7,
    }),
    201,
  ).product;
  ids.E = await createItem(
    admin,
    other.id,
    '50000',
    'E',
    '30000',
    8000,
    'Học tập',
  );

  const voucher = expectEnvelope(
    await admin.post('v1/admin/vouchers', {
      code: 'K0A10',
      name: 'K0a giảm 10% sản phẩm của B',
      discountType: 'PERCENTAGE',
      discountValue: '10',
      usageLimit: 1,
      perAccountLimit: 1,
      startsAt: isoFromNow(-HOUR),
      endsAt: isoFromNow(30 * 24 * HOUR),
    }),
    201,
  ).voucher;
  expectEnvelope(
    await admin.patch(`v1/coupons/${voucher.id}/products`, {
      productIds: [main.id],
    }),
    200,
  );

  const u1 = await createUser(anon, 'u1');
  const u2 = await createUser(anon, 'u2');
  for (const user of [u1, u2]) {
    const wallet = expectEnvelope(await user.api.get('v1/wallet'), 200).wallet;
    expect(Number(wallet.balance)).toBe(Number(WALLET));
  }

  const lines = [
    '# K0a seed output. Local staging only. Not committed.',
    `STAGING_U1_EMAIL=${u1.email}`,
    `STAGING_U1_PASSWORD=${u1.password}`,
    `STAGING_U2_EMAIL=${u2.email}`,
    `STAGING_U2_PASSWORD=${u2.password}`,
    `STAGING_PRODUCT_MAIN_ID=${main.id}`,
    `STAGING_PRODUCT_E_ID=${other.id}`,
    ...Object.entries(ids).map(([key, id]) => `STAGING_ITEM_${key}_ID=${id}`),
    `STAGING_VOUCHER_CODE=${voucher.code}`,
    `STAGING_VOUCHER_ID=${voucher.id}`,
  ];
  writeFileSync(SEED_FILE, `${lines.join('\n')}\n`);
});
