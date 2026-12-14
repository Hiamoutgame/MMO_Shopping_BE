import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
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

  it('prevents account B from updating or deleting account A cart item', async () => {
    const { service, cartRepo, cartItemRepo } = createService();
    cartRepo.findOne.mockResolvedValue({ id: 'cart-B', accountId: 'acc-B' });
    cartItemRepo.findOne.mockResolvedValue(null);
    cartItemRepo.delete.mockResolvedValue({ affected: 0 });

    await expect(
      service.updateCartItem('acc-B', 'item-of-A', { quantity: 5 }),
    ).rejects.toThrow(NotFoundException);

    await expect(service.removeCartItem('acc-B', 'item-of-A')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('assertCartOwner throws ForbiddenException for non-owner', async () => {
    const { service, cartRepo } = createService();
    cartRepo.findOne.mockResolvedValue({ id: 'cart-A', accountId: 'acc-A' });

    await expect(service.assertCartOwner('acc-B', 'cart-A')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('increments quantity when adding an existing variant to cart', async () => {
    const { service, cartRepo, manager, catalogQueryService } = createService();
    catalogQueryService.getActiveVariant.mockResolvedValue({ id: 'var-1' });
    cartRepo.findOne.mockResolvedValue({
      id: 'cart-1',
      accountId: 'acc-1',
      items: [],
    });
    const existingItem = {
      id: 'item-1',
      cartId: 'cart-1',
      productVariantId: 'var-1',
      quantity: 2,
    };
    manager.findOne.mockResolvedValue(existingItem);

    await service.addCartItem('acc-1', {
      productVariantId: 'var-1',
      quantity: 3,
    });

    expect(existingItem.quantity).toBe(5);
    expect(manager.save).toHaveBeenCalledWith(CartItem, existingItem);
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
    it('deletes a line bought in exactly the carted quantity', async () => {
      const { service, manager } = createService();
      manager.findOne.mockResolvedValue({ id: 'cart-1' });
      manager.find.mockResolvedValue([
        { id: 'ci-1', productVariantId: 'v-1', quantity: 2 },
      ]);

      await service.removePurchasedItems(manager as never, 'acc-1', [
        { productVariantId: 'v-1', quantity: 2 },
      ]);

      expect(manager.findOne).toHaveBeenCalledWith(Cart, {
        where: { accountId: 'acc-1' },
        lock: { mode: 'pessimistic_write' },
      });
      expect(manager.delete).toHaveBeenCalledWith(CartItem, { id: 'ci-1' });
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('keeps the remainder when the cart holds more than was bought', async () => {
      const { service, manager } = createService();
      manager.findOne.mockResolvedValue({ id: 'cart-1' });
      const item = { id: 'ci-1', productVariantId: 'v-1', quantity: 5 };
      manager.find.mockResolvedValue([item]);

      await service.removePurchasedItems(manager as never, 'acc-1', [
        { productVariantId: 'v-1', quantity: 2 },
        { productVariantId: 'v-1', quantity: 1 },
      ]);

      expect(manager.delete).not.toHaveBeenCalled();
      expect(manager.save).toHaveBeenCalledWith(CartItem, {
        ...item,
        quantity: 2,
      });
    });

    it('leaves variants that were not purchased untouched', async () => {
      const { service, manager } = createService();
      manager.findOne.mockResolvedValue({ id: 'cart-1' });
      manager.find.mockResolvedValue([]);

      await service.removePurchasedItems(manager as never, 'acc-1', [
        { productVariantId: 'v-1', quantity: 1 },
      ]);

      expect(manager.delete).not.toHaveBeenCalled();
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('returns quietly when the account has no cart', async () => {
      const { service, manager } = createService();
      manager.findOne.mockResolvedValue(null);

      await service.removePurchasedItems(manager as never, 'acc-1', [
        { productVariantId: 'v-1', quantity: 1 },
      ]);

      expect(manager.find).not.toHaveBeenCalled();
      expect(manager.delete).not.toHaveBeenCalled();
    });
  });
});
