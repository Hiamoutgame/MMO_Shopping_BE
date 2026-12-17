import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { slugify } from '../../../common/utils/slug';
import { AuditService } from '../../system/services/audit.service';
import { Category } from '../entities/category.entity';
import { ProductCategory } from '../entities/product-category.entity';
import { Product } from '../entities/product.entity';
import { CategoryStatus } from '../enums/category-status.enum';
import { ProductStatus } from '../enums/product-status.enum';
import { CatalogQueryService } from './catalog-query.service';
import { CatalogService, FIXED_CATALOG_CATEGORIES } from './catalog.service';

describe('CatalogService', () => {
  let service: CatalogService;

  const mockCategoryRepo = {
    find: jest.fn(),
    findOne: jest.fn(),
  };

  const mockProductQb = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    setParameters: jest.fn().mockReturnThis(),
    setParameter: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
  };

  const mockProductRepo = {
    createQueryBuilder: jest.fn(() => mockProductQb),
    findOne: jest.fn(),
    find: jest.fn().mockResolvedValue([]),
  };

  const mockProductCategoryRepo = {
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
  };

  const mockManager = {
    create: jest.fn((_entity: unknown, data: Record<string, unknown>) => ({
      id: 'prod-1',
      ...data,
    })),
    save: jest.fn((_entity: unknown, data: unknown) => Promise.resolve(data)),
    delete: jest.fn().mockResolvedValue({ affected: 0 }),
    getRepository: jest.fn(() => mockCategoryRepo),
  };

  const mockSubQueryQb = {
    select: jest.fn().mockReturnThis(),
    from: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    setParameters: jest.fn().mockReturnThis(),
    getQuery: jest.fn(() => 'SELECT DISTINCT pv.product_id FROM ...'),
    getParameters: jest.fn(() => ({})),
  };

  const mockDataSource = {
    createQueryBuilder: jest.fn(() => mockSubQueryQb),
    transaction: jest.fn((cb: (m: typeof mockManager) => unknown) =>
      cb(mockManager),
    ),
  };

  const mockCatalogQuery = {
    getSellableStatsByProduct: jest.fn().mockResolvedValue(new Map()),
    countSellableByProduct: jest.fn().mockResolvedValue(new Map()),
    countInventoryByProduct: jest.fn().mockResolvedValue(new Map()),
  };

  const mockAuditService = {
    log: jest.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CatalogService,
        { provide: getRepositoryToken(Category), useValue: mockCategoryRepo },
        { provide: getRepositoryToken(Product), useValue: mockProductRepo },
        {
          provide: getRepositoryToken(ProductCategory),
          useValue: mockProductCategoryRepo,
        },
        { provide: DataSource, useValue: mockDataSource },
        { provide: CatalogQueryService, useValue: mockCatalogQuery },
        { provide: AuditService, useValue: mockAuditService },
      ],
    }).compile();

    service = module.get<CatalogService>(CatalogService);
  });

  describe('slugify mapping', () => {
    it('normalizes Vietnamese and maps to kebab-case', () => {
      expect(slugify('Thẻ Game Liên Quân')).toBe('the-game-lien-quan');
    });
  });

  describe('assertCategoryParent', () => {
    it('rejects self-parent without touching repository', async () => {
      await expect(
        service['assertCategoryParent']('id-1', 'id-1'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects descendant as parent (cycle)', async () => {
      mockCategoryRepo.findOne.mockResolvedValueOnce({ id: 'parent-1' });
      jest
        .spyOn(
          service as unknown as {
            loadDescendantIds: (id: string) => Promise<string[]>;
          },
          'loadDescendantIds',
        )
        .mockResolvedValue(['child-1', 'parent-1']);

      await expect(
        service['assertCategoryParent']('parent-1', 'id-1'),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('fixed categories (BIZ-UI-01)', () => {
    it('returns 2 fixed categories from DB when present', async () => {
      const dbCategories = [
        {
          id: 'cat-buff',
          name: 'Sản phẩm Buff tương tác',
          slug: 'san-pham-buff-tuong-tac',
          isActive: true,
          description: 'Dịch vụ buff',
          parentId: null,
          createdAt: new Date('2026-01-01'),
          updatedAt: new Date('2026-01-01'),
        },
        {
          id: 'cat-tiktok',
          name: 'Sản phẩm TikTok',
          slug: 'san-pham-tiktok',
          isActive: true,
          description: 'Sản phẩm TikTok',
          parentId: null,
          createdAt: new Date('2026-01-01'),
          updatedAt: new Date('2026-01-01'),
        },
      ];
      mockCategoryRepo.find.mockResolvedValue(dbCategories);

      const pub = await service.listPublicCategories({});
      const admin = await service.listAdminCategories({});

      expect(pub.total).toBe(2);
      expect(pub.items.map((c) => c.slug)).toEqual([
        'san-pham-tiktok',
        'san-pham-buff-tuong-tac',
      ]);
      expect(admin.total).toBe(2);
      expect(admin.items.map((c) => c.id)).toEqual(['cat-tiktok', 'cat-buff']);
    });

    it('falls back to fixed category constants when DB is empty', async () => {
      mockCategoryRepo.find.mockResolvedValue([]);

      const res = await service.listPublicCategories({});

      expect(res.total).toBe(2);
      expect(res.items).toHaveLength(2);
      expect(res.items[0]).toMatchObject({
        slug: FIXED_CATALOG_CATEGORIES[0].slug,
        name: FIXED_CATALOG_CATEGORIES[0].name,
        status: CategoryStatus.ACTIVE,
      });
      expect(res.items[1]).toMatchObject({
        slug: FIXED_CATALOG_CATEGORIES[1].slug,
        name: FIXED_CATALOG_CATEGORIES[1].name,
        status: CategoryStatus.ACTIVE,
      });
    });
  });

  describe('listAdminProducts (BIZ-UI-02)', () => {
    it('excludes internal buff-* products from admin catalog', async () => {
      await service.listAdminProducts({ page: 1, pageSize: 20 });

      expect(mockProductQb.andWhere).toHaveBeenCalledWith(
        'product.slug NOT LIKE :buffPrefix',
        { buffPrefix: 'buff-%' },
      );
    });
  });

  describe('createProduct', () => {
    it('stores warrantyDurationDays on the Kho and returns no variants', async () => {
      mockProductRepo.findOne.mockResolvedValue(null);
      mockCategoryRepo.findOne.mockResolvedValue(null);
      mockCategoryRepo.find.mockResolvedValue([]);
      mockCatalogQuery.countSellableByProduct.mockResolvedValue(
        new Map([['prod-1', 2]]),
      );
      mockCatalogQuery.countInventoryByProduct.mockResolvedValue(
        new Map([['prod-1', 5]]),
      );

      const res = await service.createProduct(
        { name: 'Kho TikTok', warrantyDurationDays: 7 },
        'admin-1',
        '127.0.0.1',
      );

      expect(mockManager.create).toHaveBeenCalledWith(
        Product,
        expect.objectContaining({ warrantyDurationDays: 7 }),
      );
      expect(res.product).toMatchObject({
        warrantyDurationDays: 7,
        availableCount: 2,
        inventoryCount: 5,
      });
      expect(res.product).not.toHaveProperty('variants');
    });

    it('auto-assigns san-pham-tiktok category when categoryIds is omitted', async () => {
      mockProductRepo.findOne.mockResolvedValue(null);
      mockCategoryRepo.findOne.mockResolvedValue({
        id: 'cat-tiktok-uuid',
        slug: 'san-pham-tiktok',
      });
      mockCategoryRepo.find.mockResolvedValue([
        { id: 'cat-tiktok-uuid', slug: 'san-pham-tiktok' },
      ]);

      await service.createProduct(
        { name: 'TikTok US Verified' },
        'admin-1',
        '127.0.0.1',
      );

      expect(mockCategoryRepo.findOne).toHaveBeenCalledWith({
        where: { slug: 'san-pham-tiktok' },
      });
      expect(mockManager.create).toHaveBeenCalledWith(
        ProductCategory,
        expect.objectContaining({
          productId: 'prod-1',
          categoryId: 'cat-tiktok-uuid',
          isPrimary: true,
        }),
      );
    });
  });

  describe('public catalog hides INACTIVE products', () => {
    it('filters listPublicProducts to ACTIVE products only', async () => {
      await service.listPublicProducts({ page: 1, pageSize: 20 });

      expect(mockProductQb.andWhere).toHaveBeenCalledWith(
        'product.status = :productStatus',
        { productStatus: ProductStatus.ACTIVE },
      );
    });

    it('lists only products with sellable accounts, excludes buff-* and filters on account price', async () => {
      await service.listPublicProducts({
        page: 1,
        pageSize: 20,
        minPrice: '50000',
        maxPrice: '200000',
      });

      expect(mockProductQb.andWhere).toHaveBeenCalledWith(
        'product.slug NOT LIKE :buffPrefix',
        { buffPrefix: 'buff-%' },
      );
      const call = mockProductQb.andWhere.mock.calls.find(([sql]: [string]) =>
        sql.includes('inventory_items'),
      ) as [string, Record<string, string>];
      expect(call[0]).toContain('inv.price > 0');
      expect(call[0]).toContain('cardinality(inv.preview_images) >= 1');
      expect(call[0]).toContain('inv.price >= :minPrice');
      expect(call[0]).toContain('inv.price <= :maxPrice');
      expect(call[1]).toMatchObject({
        minPrice: '50000',
        maxPrice: '200000',
      });
    });

    it('serializes minPrice/totalAvailable from sellable accounts without variants', async () => {
      mockCatalogQuery.getSellableStatsByProduct.mockResolvedValue(
        new Map([['prod-1', { count: 3, minPrice: '80000.0000' }]]),
      );
      mockProductQb.getManyAndCount.mockResolvedValueOnce([
        [
          {
            id: 'prod-1',
            name: 'Kho A',
            slug: 'kho-a',
            description: null,
            images: [],
            warrantyDurationDays: 7,
          },
          {
            id: 'prod-2',
            name: 'Kho B',
            slug: 'kho-b',
            description: null,
            images: [],
          },
        ],
        2,
      ]);

      const res = await service.listPublicProducts({ page: 1, pageSize: 20 });

      expect(res.items[0]).toMatchObject({
        id: 'prod-1',
        minPrice: '80000.0000',
        totalAvailable: 3,
        warrantyDurationDays: 7,
      });
      expect(res.items[1]).toMatchObject({
        minPrice: null,
        totalAvailable: 0,
        warrantyDurationDays: null,
      });
      expect(res.items[0]).not.toHaveProperty('variants');
    });

    it('rejects getPublicProduct when product is INACTIVE or not found', async () => {
      mockProductRepo.findOne.mockResolvedValue(null);

      await expect(service.getPublicProduct('prod-inactive')).rejects.toThrow(
        NotFoundException,
      );
      expect(mockProductRepo.findOne).toHaveBeenCalledWith({
        where: { id: 'prod-inactive', status: ProductStatus.ACTIVE },
      });
    });
  });
});
