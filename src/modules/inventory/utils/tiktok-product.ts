import { BadRequestException } from '@nestjs/common';

/** Sản phẩm nội bộ của dịch vụ Buff tương tác luôn có slug bắt đầu bằng `buff-`. */
export const BUFF_PRODUCT_SLUG_PREFIX = 'buff-';

export function isBuffProductSlug(slug?: string | null): boolean {
  return typeof slug === 'string' && slug.startsWith(BUFF_PRODUCT_SLUG_PREFIX);
}

export function nonTikTokProductError(): BadRequestException {
  return new BadRequestException({
    success: false,
    data: null,
    message:
      'Chỉ áp dụng cho Sản phẩm TikTok, không áp dụng cho sản phẩm Buff.',
    errorCode: 'NON_TIKTOK_PRODUCT_NOT_ALLOWED',
  });
}

export function assertTikTokProductSlug(slug?: string | null): void {
  if (isBuffProductSlug(slug)) {
    throw nonTikTokProductError();
  }
}
