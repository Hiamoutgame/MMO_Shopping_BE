import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Repository } from 'typeorm';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { ListingSort } from '../dto/query-listing.dto';
import { ListingService } from './listing.service';

describe('ListingService', () => {
  const createService = () => {
    const qb = {
      innerJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      getOne: jest.fn().mockResolvedValue(null),
    };
    const repo = { createQueryBuilder: jest.fn().mockReturnValue(qb) };
    const service = new ListingService(
      repo as unknown as Repository<InventoryItem>,
    );
    return { service, qb };
  };

  const row = {
    id: 'inv-1',
    productId: 'prod-1',
    price: '120000',
    previewImages: ['https://cdn/b1.webp'],
    publicMetadata: { followerCount: 10, videoCount: 2, niche: 'Du lich' },
    createdAt: new Date('2026-12-17T03:00:00Z'),
    encryptedPayload: 'SECRET',
    costPrice: '50000.0000',
    metadata: { internal: true },
    orderItemId: 'oi-1',
    reservedUntil: null,
    product: {
      id: 'prod-1',
      name: 'Kho du lich',
      slug: 'kho-du-lich',
      description: 'Mo ta',
      images: ['https://cdn/p.webp'],
      warrantyDurationDays: 7,
    },
  };

  it('only lists sellable accounts: AVAILABLE, price > 0, ACTIVE, not deleted, not buff-*', async () => {
    const { service, qb } = createService();

    await service.listListings({ page: 1, pageSize: 20 });

    expect(qb.where).toHaveBeenCalledWith('item.status = :status', {
      status: 'AVAILABLE',
    });
    expect(qb.andWhere).toHaveBeenCalledWith('item.price > 0');
    expect(qb.andWhere).toHaveBeenCalledWith(
      'cardinality(item.preview_images) >= 1',
    );
    expect(qb.andWhere).toHaveBeenCalledWith('product.deletedAt IS NULL');
    expect(qb.andWhere).toHaveBeenCalledWith(
      'product.slug NOT LIKE :buffPrefix',
      { buffPrefix: 'buff-%' },
    );
    const selected = (qb.select.mock.calls[0] as [string[]])[0];
    expect(selected).not.toContain('item.encryptedPayload');
    expect(selected).not.toContain('item.costPrice');
  });

  it('serializes only contract fields and never leaks secrets', async () => {
    const { service, qb } = createService();
    qb.getManyAndCount.mockResolvedValueOnce([[row], 1]);

    const res = await service.listListings({ page: 1, pageSize: 20 });

    expect(res.items[0]).toEqual({
      id: 'inv-1',
      productId: 'prod-1',
      productName: 'Kho du lich',
      productSlug: 'kho-du-lich',
      price: '120000.0000',
      warrantyDurationDays: 7,
      previewImages: ['https://cdn/b1.webp'],
      publicMetadata: row.publicMetadata,
      createdAt: row.createdAt,
    });
    expect(JSON.stringify(res)).not.toContain('SECRET');
    expect(res).toMatchObject({
      total: 1,
      page: 1,
      pageSize: 20,
      totalPages: 1,
    });
  });

  it('rejects minPrice greater than maxPrice using decimal comparison', async () => {
    const { service } = createService();

    await expect(
      service.listListings({ minPrice: '100000', maxPrice: '99999.5' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.listListings({ minPrice: '9', maxPrice: '10' }),
    ).resolves.toBeDefined();
  });

  it('sorts by price with id as tiebreaker', async () => {
    const { service, qb } = createService();

    await service.listListings({ sort: ListingSort.PRICE_ASC });

    expect(qb.orderBy).toHaveBeenCalledWith('item.price', 'ASC');
    expect(qb.addOrderBy).toHaveBeenCalledWith('item.id', 'ASC');
  });

  it('getListing returns NOT_FOUND when not sellable and detail fields when found', async () => {
    const { service, qb } = createService();

    await expect(service.getListing('inv-x')).rejects.toBeInstanceOf(
      NotFoundException,
    );

    qb.getOne.mockResolvedValueOnce(row);
    const res = await service.getListing('inv-1');
    expect(res.listing).toMatchObject({
      id: 'inv-1',
      productDescription: 'Mo ta',
      productImageUrls: ['https://cdn/p.webp'],
    });
    expect(JSON.stringify(res)).not.toContain('SECRET');
    expect(res.listing).not.toHaveProperty('costPrice');
  });
});
