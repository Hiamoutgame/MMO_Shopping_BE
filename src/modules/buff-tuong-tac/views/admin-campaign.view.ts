import { money } from '../../../common/utils/money';
import type { BuffCampaign } from '../entities/buff-campaign.entity';

export function toAdminCampaign({ product, ...campaign }: BuffCampaign) {
  const pricePerThousand = money(product?.basePrice ?? 0).times(1000);
  return {
    ...campaign,
    pricePerThousand: pricePerThousand.gt(0)
      ? pricePerThousand.toFixed(0)
      : null,
  };
}
