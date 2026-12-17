import { money } from '../../../common/utils/money';
import type { Product } from '../../catalog/entities/product.entity';
import type { BuffCampaign } from '../entities/buff-campaign.entity';

export function pricePerThousandOf(product?: Product | null): string | null {
  const price = money(product?.basePrice ?? 0).times(1000);
  return price.gt(0) ? price.toFixed(0) : null;
}

export function toAdminCampaign({ product, ...campaign }: BuffCampaign) {
  return { ...campaign, pricePerThousand: pricePerThousandOf(product) };
}
