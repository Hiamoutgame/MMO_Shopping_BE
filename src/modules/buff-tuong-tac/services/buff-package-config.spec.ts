import { ConflictException } from '@nestjs/common';
import { Product } from '../../catalog/entities/product.entity';
import { BuffType } from '../enums/buff-type.enum';
import { toAdminCampaign } from '../views/admin-campaign.view';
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
  const api = { getServiceConfiguration: jest.fn() };
  const service = new BuffTuongTacService(
    campaignRepo as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    api as never,
    {} as never,
  );
  const dto = {
    name: 'Tăng lượt xem TikTok',
    buffType: BuffType.VIEW,
    platform: 'tiktok',
    externalServiceId: 7910,
    pricePerThousand: '15500',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    campaignRepo.findOne.mockResolvedValue(null);
    manager.findOne.mockResolvedValue(null);
    api.getServiceConfiguration.mockResolvedValue({
      type: 'Default',
      min: 10,
      max: 5000,
    });
  });

  it('creates a package from a service and a price alone', async () => {
    const saved = await service.createCampaign(dto);

    expect(save).toHaveBeenCalledWith(
      Product,
      expect.objectContaining({ basePrice: '15.5000', status: 'INACTIVE' }),
    );
    expect(saved).toMatchObject({
      productId: 'product-new',
      externalMinQuantity: 10,
      maxQuantityPerOrder: 5000,
    });
    expect(saved.slug).toMatch(/^tang-luot-xem-tiktok-[0-9a-f]{8}$/);
    expect(toAdminCampaign(saved).pricePerThousand).toBe('15500');
  });

  it('rejects a package without a price', async () => {
    await expect(
      service.createCampaign({ ...dto, pricePerThousand: undefined }),
    ).rejects.toThrow('pricePerThousand');
    expect(save).not.toHaveBeenCalled();
  });

  it('never reprices a catalogue product an older package points to', async () => {
    campaignRepo.findOne.mockResolvedValue({
      id: 'campaign-1',
      slug: 'cu',
      name: 'Gói cũ',
      productId: 'product-shop',
      maxQuantityPerOrder: 100,
      startTime: new Date('2026-01-01'),
      endTime: new Date('2027-01-01'),
    });

    const saved = await service.updateCampaign('campaign-1', {
      pricePerThousand: '2000',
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
});
