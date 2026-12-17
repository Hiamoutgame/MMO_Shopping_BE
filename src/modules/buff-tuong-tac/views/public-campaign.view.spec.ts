import { BuffCampaign } from '../entities/buff-campaign.entity';
import { BuffType } from '../enums/buff-type.enum';
import { CampaignStatus } from '../enums/campaign-status.enum';
import { toPublicCampaign } from './public-campaign.view';

describe('toPublicCampaign', () => {
  const campaign = {
    id: 'campaign-1',
    productId: 'product-1',
    name: 'Tăng view',
    slug: 'tang-view',
    buffType: BuffType.VIEW,
    platform: 'tiktok',
    maxQuantityPerOrder: 500,
    externalServiceId: 4242,
    externalServiceType: 'Default',
    externalMinQuantity: 100,
    externalMaxQuantity: 300,
    status: CampaignStatus.ACTIVE,
    product: { name: 'View TikTok', minimumSellingPrice: '9999.0000' },
  } as unknown as BuffCampaign;

  it('hides provider, cost and internal fields', () => {
    const body = JSON.stringify(toPublicCampaign(campaign));
    expect(body).not.toMatch(/external|4242|9999/);
  });

  it('exposes the quantity range and input type that an order accepts', () => {
    expect(toPublicCampaign(campaign)).toMatchObject({
      inputType: 'QUANTITY',
      minQuantity: 100,
      maxQuantity: 300,
      productName: 'View TikTok',
    });
    expect(
      toPublicCampaign({
        ...campaign,
        externalServiceType: 'Custom Comments',
      }).inputType,
    ).toBe('COMMENTS');
  });
});
