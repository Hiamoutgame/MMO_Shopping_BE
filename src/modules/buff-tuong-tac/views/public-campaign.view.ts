import type { BuffCampaign } from '../entities/buff-campaign.entity';
import { pricePerThousandOf } from './admin-campaign.view';

// Không đưa vào đây: mã dịch vụ và giá nhập của nhà cung cấp, giá tối thiểu.
export function toPublicCampaign(campaign: BuffCampaign) {
  return {
    id: campaign.id,
    name: campaign.name,
    slug: campaign.slug,
    description: campaign.description ?? null,
    imageUrl: campaign.imageUrl ?? null,
    buffType: campaign.buffType,
    platform: campaign.platform ?? null,
    inputType:
      campaign.externalServiceType === 'Custom Comments'
        ? ('COMMENTS' as const)
        : ('QUANTITY' as const),
    minQuantity: campaign.externalMinQuantity ?? 1,
    maxQuantity: Math.min(
      campaign.maxQuantityPerOrder,
      campaign.externalMaxQuantity ?? campaign.maxQuantityPerOrder,
    ),
    productId: campaign.productId,
    productName: campaign.product?.name ?? null,
    pricePerThousand: pricePerThousandOf(campaign.product),
    startTime: campaign.startTime,
    endTime: campaign.endTime,
    status: campaign.status,
  };
}
