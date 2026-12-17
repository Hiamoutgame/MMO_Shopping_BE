import { randomBytes, randomUUID } from 'crypto';
import { expect } from '@playwright/test';
import { ApiClient, expectEnvelope } from './api-client';

export const PUBLIC_METADATA = {
  followerCount: 100,
  videoCount: 5,
  niche: 'e2e',
};

/** Every row created by the suite carries this prefix. */
export const E2E_PREFIX = 'e2e';

export function rand(bytes = 4): string {
  return randomBytes(bytes).toString('hex');
}

export function uniq(label: string): string {
  return `${E2E_PREFIX}_${Date.now()}_${rand()}_${label}`;
}

export function uniqEmail(label = 'user'): string {
  return `${uniq(label)}@example.test`.toLowerCase();
}

/** Voucher codes are stored upper-case and limited to 50 chars. */
export function uniqVoucherCode(label = 'V'): string {
  return `E2E_${Date.now()}_${rand().toUpperCase()}_${label}`.slice(0, 50);
}

export function idempotencyKey(label = 'key'): string {
  return uniq(label);
}

export function randomId(): string {
  return randomUUID();
}

export function isoFromNow(ms: number): string {
  return new Date(Date.now() + ms).toISOString();
}

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;

export interface SellableProduct {
  productId: string;
  /** Giá bán mỗi tài khoản (decimal string đã nhập). */
  price: string;
  /** inventoryItemId của từng tài khoản, theo thứ tự tạo (cũ nhất trước). */
  inventoryItemIds: string[];
  payloads: Record<string, unknown>[];
}

export async function createProduct(
  admin: ApiClient,
  overrides: Record<string, unknown> = {},
): Promise<{ id: string; slug: string }> {
  const slug = uniq('product').replace(/_/g, '-');
  const result = await admin.post('v1/admin/products', {
    name: uniq('product'),
    slug,
    status: 'ACTIVE',
    ...overrides,
  });
  const data = expectEnvelope(result, 201);
  return { id: data.product.id, slug: data.product.slug };
}

/** Tạo `count` tài khoản TikTok trong Kho `productId`, mỗi tài khoản có `price`. */
export async function createInventory(
  admin: ApiClient,
  productId: string,
  count: number,
  options: {
    price?: string;
    costPrice?: string | null;
    previewImages?: string[];
  } = {},
): Promise<{ ids: string[]; payloads: Record<string, unknown>[] }> {
  const ids: string[] = [];
  const payloads: Record<string, unknown>[] = [];
  const previewImages = options.previewImages ?? [
    'https://cdn.example.com/preview-default.webp',
  ];
  for (let index = 0; index < count; index += 1) {
    const payload = { code: uniq(`code${index}`) };
    const result = await admin.post('v1/admin/inventory-items', {
      productId,
      price: options.price ?? '100000',
      payload,
      previewImages,
      publicMetadata: PUBLIC_METADATA,
      ...(options.costPrice == null ? {} : { costPrice: options.costPrice }),
    });
    const data = expectEnvelope(result, 201);
    ids.push(data.inventoryItem.id);
    payloads.push(payload);
  }
  return { ids, payloads };
}

/** Kho ACTIVE + `stock` tài khoản AVAILABLE, mỗi tài khoản bán giá `price`. */
export async function createSellableProduct(
  admin: ApiClient,
  options: {
    price?: string;
    stock?: number;
    product?: Record<string, unknown>;
  } = {},
): Promise<SellableProduct> {
  const product = await createProduct(admin, options.product);
  const price = options.price ?? '100000';
  const inventory = await createInventory(
    admin,
    product.id,
    options.stock ?? 1,
    {
      price,
    },
  );
  return {
    productId: product.id,
    price,
    inventoryItemIds: inventory.ids,
    payloads: inventory.payloads,
  };
}

/** Thêm đúng một tài khoản vào giỏ; `201` dòng mới, `200` đã có. */
export async function addToCart(user: ApiClient, inventoryItemId: string) {
  const result = await user.post('v1/cart/items', { inventoryItemId });
  return expectEnvelope(result, [200, 201]).cart;
}

/** Thêm nhiều tài khoản vào giỏ, trả giỏ cuối cùng. */
export async function addAllToCart(
  user: ApiClient,
  inventoryItemIds: string[],
) {
  let cart: any;
  for (const id of inventoryItemIds) {
    cart = await addToCart(user, id);
  }
  return cart;
}

export async function createVoucher(
  admin: ApiClient,
  overrides: Record<string, unknown> = {},
) {
  const result = await admin.post('v1/admin/vouchers', {
    code: uniqVoucherCode(),
    name: uniq('voucher'),
    discountType: 'PERCENTAGE',
    discountValue: '10',
    usageLimit: 100,
    perAccountLimit: 1,
    startsAt: isoFromNow(-HOUR),
    endsAt: isoFromNow(DAY),
    ...overrides,
  });
  return expectEnvelope(result, 201).voucher as {
    id: string;
    code: string;
    usedCount: number;
  };
}

export async function inventoryStatuses(
  admin: ApiClient,
  productId: string,
): Promise<Record<string, number>> {
  const result = await admin.get('v1/admin/inventory-items', {
    params: { productId, pageSize: 100 },
  });
  const data = expectEnvelope(result, 200);
  const counts: Record<string, number> = {};
  for (const item of data.items as { status: string }[]) {
    counts[item.status] = (counts[item.status] || 0) + 1;
  }
  return counts;
}

export async function walletBalance(user: ApiClient): Promise<string> {
  const result = await user.get('v1/wallet');
  return expectEnvelope(result, 200).wallet.balance as string;
}

export async function cartItems(user: ApiClient) {
  const result = await user.get('v1/cart');
  return expectEnvelope(result, 200).cart.items as {
    id: string;
    inventoryItemId: string;
    price: string | null;
    isPurchasable: boolean;
  }[];
}

export async function checkout(
  user: ApiClient,
  body: Record<string, unknown> = {},
  key: string = idempotencyKey('checkout'),
) {
  return user.post('v1/checkout', body, {
    headers: { 'Idempotency-Key': key },
  });
}

export function expectStatus(result: { status: number }, status: number) {
  expect(result.status).toBe(status);
}
