import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, In, Repository } from 'typeorm';
import { ProductStatus } from '../../catalog/enums/product-status.enum';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { CatalogQueryService } from '../../catalog/services/catalog-query.service';
import { CartItem } from '../entities/cart-item.entity';
import { Cart } from '../entities/cart.entity';
import { Favorite } from '../entities/favorite.entity';
import { ProductView } from '../entities/product-view.entity';
import { ShoppingService } from './shopping.service';

describe('ShoppingService', () => {
  const createService = () => {
    const cartRepo = {
      findOne: jest.fn(),
      create: jest.fn((data: Partial<Cart>) => data),
      save: jest.fn(),
    };
    const cartItemRepo = {
      findOne: jest.fn(),
      save: jest.fn(),
      delete: jest.fn(),
    };
    const favoriteRepo = {
      find: jest.fn(),
      findOne: jest.fn(),
      create: jest.fn((data: Partial<Favorite>) => data),
      save: jest.fn(),
      delete: jest.fn(),
    };
    const productViewRepo = {
      create: jest.fn((data: Partial<ProductView>) => data),
      save: jest.fn(),
    };
    const qb = {
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      groupBy: jest.fn().mockReturnThis(),
      getRawMany: jest.fn().mockResolvedValue([]),
    };
    const manager = {
      findOne: jest.fn(),
      create: jest.fn((_entity: unknown, data: unknown) => data),
      save: jest.fn(),
      find: jest.fn(),
      delete: jest.fn(),
    };
    const dataSource = {
      transaction: jest.fn((cb: (m: typeof manager) => Promise<unknown>) =>
        cb(manager),
      ),
      getRepository: jest.fn().mockReturnValue({
        createQueryBuilder: jest.fn().mockReturnValue(qb),
      }),
    };
    const catalogQueryService = {
      getActiveVariant: jest.fn(),
      getActiveProduct: jest.fn(),
    };

    const service = new ShoppingService(
      cartRepo as unknown as Repository<Cart>,
      cartItemRepo as unknown as Repository<CartItem>,
      favoriteRepo as unknown as Repository<Favorite>,
      productViewRepo as unknown as Repository<ProductView>,
      dataSource as unknown as DataSource,
      catalogQueryService as unknown as CatalogQueryService,
    );

    return {
      service,
      cartRepo,
      cartItemRepo,
      favoriteRepo,
      productViewRepo,
      manager,
      catalogQueryService,
    };
  };

  it('prevents account B from deleting account A cart item', async () => {
    const { service, cartRepo, cartItemRepo } = createService();
    cartRepo.findOne.mockResolvedValue({ id: 'cart-B', accountId: 'acc-B' });
    cartItemRepo.delete.mockResolvedValue({ affected: 0 });

    await expect(service.removeCartItem('acc-B', 'item-of-A')).rejects.toThrow(
      NotFoundException,
    );
    expect(cartItemRepo.delete).toHaveBeenCalledWith({
      id: 'item-of-A',
      cartId: 'cart-B',
    });
  });

  it('assertCartOwner throws ForbiddenException for non-owner', async () => {
    const { service, cartRepo } = createService();
    cartRepo.findOne.mockResolvedValue({ id: 'cart-A', accountId: 'acc-A' });

    await expect(service.assertCartOwner('acc-B', 'cart-A')).rejects.toThrow(
      ForbiddenException,
    );
  });

  describe('addCartItem', () => {
    const sellable = (overrides: Record<string, unknown> = {}) => ({
      id: 'acc-1',
      status: InventoryItemStatus.AVAILABLE,
      price: '150000.0000',
      previewImages: ['https://cdn.example.com/preview-1.webp'],
      product: {
        id: 'prod-1',
        slug: 'tiktok-us',
        status: ProductStatus.ACTIVE,
        deletedAt: null,
      },
      ...overrides,
    });

    it('does not duplicate when the same account is added twice (200)', async () => {
      const { service, cartRepo, manager } = createService();
      cartRepo.findOne.mockResolvedValue({
        id: 'cart-1',
        accountId: 'acc-1',
        items: [],
      });
      manager.findOne.mockResolvedValueOnce({
        id: 'ci-1',
        cartId: 'cart-1',
        inventoryItemId: 'acc-1',
      });

      const result = await service.addCartItem('user-1', {
        inventoryItemId: 'acc-1',
      });

      expect(result.created).toBe(false);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('adds a new line for a sellable account (201)', async () => {
      const { service, cartRepo, manager } = createService();
      cartRepo.findOne.mockResolvedValue({
        id: 'cart-1',
        accountId: 'user-1',
        items: [],
      });
      manager.findOne
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(sellable());

      const result = await service.addCartItem('user-1', {
        inventoryItemId: 'acc-1',
      });

      expect(result.created).toBe(true);
      expect(manager.save).toHaveBeenCalledWith(CartItem, {
        cartId: 'cart-1',
        inventoryItemId: 'acc-1',
      });
    });

    it.each([
      ['missing', null],
      ['not AVAILABLE', sellable({ status: InventoryItemStatus.SOLD })],
      ['RESERVED', sellable({ status: InventoryItemStatus.RESERVED })],
      ['price 0', sellable({ price: '0.0000' })],
      ['no previewImages', sellable({ previewImages: [] })],
      [
        'product inactive',
        sellable({
          product: {
            id: 'p',
            slug: 's',
            status: ProductStatus.INACTIVE,
            deletedAt: null,
          },
        }),
      ],
      [
        'buff product',
        sellable({
          product: {
            id: 'p',
            slug: 'buff-follow',
            status: ProductStatus.ACTIVE,
            deletedAt: null,
          },
        }),
      ],
    ])('rejects %s with INVENTORY_NOT_AVAILABLE', async (_name, item) => {
      const { service, cartRepo, manager } = createService();
      cartRepo.findOne.mockResolvedValue({
        id: 'cart-1',
        accountId: 'user-1',
        items: [],
      });
      manager.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce(item);

      await expect(
        service.addCartItem('user-1', { inventoryItemId: 'acc-1' }),
      ).rejects.toMatchObject({
        response: { errorCode: 'INVENTORY_NOT_AVAILABLE' },
      });
      expect(manager.save).not.toHaveBeenCalled();
    });
  });

  it('keeps favorite unique when adding same product twice', async () => {
    const { service, favoriteRepo, catalogQueryService } = createService();
    catalogQueryService.getActiveProduct.mockResolvedValue({ id: 'prod-1' });
    favoriteRepo.findOne.mockResolvedValue({
      id: 'fav-1',
      accountId: 'acc-1',
      productId: 'prod-1',
    });

    const result = await service.addFavorite('acc-1', { productId: 'prod-1' });
    expect(result).toEqual({
      favorite: { id: 'fav-1', productId: 'prod-1' },
    });
    expect(favoriteRepo.save).not.toHaveBeenCalled();
  });

  it('requires sessionId for anonymous product views', async () => {
    const { service } = createService();

    await expect(
      service.recordProductView({ productId: 'prod-1' }, null),
    ).rejects.toThrow(BadRequestException);
  });

  describe('removePurchasedItems', () => {
    it('deletes only the cart lines holding the purchased accounts', async () => {
      const { service, manager } = createService();
      manager.findOne.mockResolvedValue({ id: 'cart-1' });

      await service.removePurchasedItems(manager as never, 'acc-1', [
        'acc-B',
        'acc-B',
      ]);

      expect(manager.findOne).toHaveBeenCalledWith(Cart, {
        where: { accountId: 'acc-1' },
        lock: { mode: 'pessimistic_write' },
      });
      expect(manager.delete).toHaveBeenCalledTimes(1);
      expect(manager.delete).toHaveBeenCalledWith(CartItem, {
        cartId: 'cart-1',
        inventoryItemId: In(['acc-B']),
      });
    });

    it('does nothing for an empty list', async () => {
      const { service, manager } = createService();

      await service.removePurchasedItems(manager as never, 'acc-1', []);

      expect(manager.findOne).not.toHaveBeenCalled();
      expect(manager.delete).not.toHaveBeenCalled();
    });

    it('returns quietly when the account has no cart', async () => {
      const { service, manager } = createService();
      manager.findOne.mockResolvedValue(null);

      await service.removePurchasedItems(manager as never, 'acc-1', ['acc-A']);

      expect(manager.delete).not.toHaveBeenCalled();
    });
  });
});
