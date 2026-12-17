import { ConflictException } from '@nestjs/common';
import { Product } from '../../catalog/entities/product.entity';
import { BuffType } from '../enums/buff-type.enum';
import { toAdminCampaign } from '../views/admin-campaign.view';
import { sellPricePerThousand } from '../buff-pricing';
import { BuffTuongTacService } from './buff-tuong-tac.service';

describe('Buff package configuration', () => {
  const save = jest.fn((_entity: unknown, data: object) =>
    Promise.resolve({ id: 'product-new', ...data }),
  );
  const manager = {
    findOne: jest.fn(),
    create: jest.fn((_entity: unknown, data: object) => data),
    save,
  };
  const campaignRepo = {
    findOne: jest.fn(),
    create: jest.fn((data: object) => data),
    manager: {
      transaction: (run: (m: typeof manager) => unknown) => run(manager),
    },
  };
  const api = {
    getServiceConfiguration: jest.fn(),
    listOrderableServices: jest.fn(),
  };
  const settings = { getGroup: jest.fn(), setGroup: jest.fn() };
  const service = new BuffTuongTacService(
    campaignRepo as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    api as never,
    {} as never,
    settings as never,
  );
  const dto = {
    name: 'Tăng lượt xem TikTok',
    buffType: BuffType.VIEW,
    platform: 'tiktok',
    externalServiceId: 7910,
  };

  beforeEach(() => {
    jest.clearAllMocks();
    campaignRepo.findOne.mockResolvedValue(null);
    manager.findOne.mockResolvedValue(null);
    settings.getGroup.mockResolvedValue({
      usdToVnd: 25000,
      commissionPercent: 40,
    });
    api.getServiceConfiguration.mockResolvedValue({
      rate: '0.0275',
      type: 'Default',
      min: 10,
      max: 5000,
    });
  });

  it('adds the commission percent to the provider cost', () => {
    const settings = { usdToVnd: 25000, commissionPercent: 40 };
    expect(sellPricePerThousand('0.0275', settings)).toBe('963');
    expect(sellPricePerThousand('2', settings)).toBe('70000');
    expect(sellPricePerThousand('0.00001', settings)).toBe('1');
  });

  it('prices a new package from the provider rate and commission', async () => {
    const saved = await service.createCampaign(dto);

    expect(save).toHaveBeenCalledWith(
      Product,
      expect.objectContaining({ basePrice: '0.9630', status: 'INACTIVE' }),
    );
    expect(saved).toMatchObject({
      productId: 'product-new',
      externalMinQuantity: 10,
      maxQuantityPerOrder: 5000,
    });
    expect(saved.slug).toMatch(/^tang-luot-xem-tiktok-[0-9a-f]{8}$/);
    expect(toAdminCampaign(saved).pricePerThousand).toBe('963');
  });

  it('rejects a package without a provider service', async () => {
    await expect(
      service.createCampaign({ ...dto, externalServiceId: undefined }),
    ).rejects.toThrow('dịch vụ');
    expect(save).not.toHaveBeenCalled();
  });

  it('never reprices a catalogue product an older package points to', async () => {
    campaignRepo.findOne.mockResolvedValue({
      id: 'campaign-1',
      slug: 'cu',
      name: 'Gói cũ',
      productId: 'product-shop',
      externalServiceId: 7910,
      maxQuantityPerOrder: 100,
      startTime: new Date('2026-01-01'),
      endTime: new Date('2027-01-01'),
    });

    const saved = await service.updateCampaign('campaign-1', {
      name: 'Gói mới',
    });

    expect(saved.productId).toBe('product-new');
    expect(save).toHaveBeenCalledWith(
      Product,
      expect.not.objectContaining({ id: 'product-shop' }),
    );
  });

  it('explains when the service already has a package', async () => {
    save.mockRejectedValueOnce({ code: '23505' });
    await expect(service.createCampaign(dto)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('reprices every package and reports services that disappeared', async () => {
    const find = jest.fn().mockResolvedValue([
      { id: 'a', slug: 'a', name: 'Còn', externalServiceId: 7910 },
      { id: 'b', slug: 'b', name: 'Mất', externalServiceId: 1 },
    ]);
    Object.assign(campaignRepo, { find });
    api.listOrderableServices.mockResolvedValue([
      { serviceId: 7910, rate: '2' },
    ]);

    const result = await service.updatePricingSettings({
      usdToVnd: 25000,
      commissionPercent: 40,
    });

    expect(settings.setGroup).toHaveBeenCalledWith('buff_pricing', {
      usdToVnd: 25000,
      commissionPercent: 40,
    });
    expect(result).toMatchObject({ updated: 1, unavailable: ['Mất'] });
    expect(save).toHaveBeenCalledWith(
      Product,
      expect.objectContaining({ slug: 'buff-a', basePrice: '70.0000' }),
    );
  });
});
