import { money } from '../../common/utils/money';

export const BUFF_PRICING_SETTINGS_GROUP = 'buff_pricing';

export interface BuffPricingSettings {
  usdToVnd: number;
  commissionPercent: number;
}

export const DEFAULT_BUFF_PRICING: BuffPricingSettings = {
  usdToVnd: 26000,
  commissionPercent: 50,
};

// rate của nhà cung cấp là USD cho 1.000 lượt. Làm tròn lên đồng để không bán lỗ.
export function sellPricePerThousand(
  rateUsd: string,
  { usdToVnd, commissionPercent }: BuffPricingSettings,
): string {
  const price = money(rateUsd)
    .times(usdToVnd)
    .times(100 + commissionPercent)
    .div(100)
    .ceil();
  return price.lt(1) ? '1' : price.toFixed(0);
}
