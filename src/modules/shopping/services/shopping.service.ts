import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { CatalogQueryService } from '../../catalog/services/catalog-query.service';
import { ProductStatus } from '../../catalog/enums/product-status.enum';
import { AddCartItemDto } from '../dto/cart-item.dto';
import { CreateFavoriteDto } from '../dto/favorite.dto';
import { CreateProductViewDto } from '../dto/product-view.dto';
import { CartItem } from '../entities/cart-item.entity';
import { Cart } from '../entities/cart.entity';
import { Favorite } from '../entities/favorite.entity';
import { ProductView } from '../entities/product-view.entity';

@Injectable()
export class ShoppingService {
  constructor(
    @InjectRepository(Cart)
    private readonly cartRepository: Repository<Cart>,
    @InjectRepository(CartItem)
    private readonly cartItemRepository: Repository<CartItem>,
    @InjectRepository(Favorite)
    private readonly favoriteRepository: Repository<Favorite>,
    @InjectRepository(ProductView)
    private readonly productViewRepository: Repository<ProductView>,
    private readonly dataSource: DataSource,
    private readonly catalogQueryService: CatalogQueryService,
  ) {}

  async getCart(accountId: string) {
    const cart = await this.ensureCart(accountId);
    return { cart: await this.serializeCart(cart.id) };
  }

  /**
   * Thêm đúng một tài khoản vào giỏ. Idempotent: đã có -> created=false (200),
   * mới -> created=true (201). Không giữ chỗ tài khoản (FR-008).
   */
  async addCartItem(accountId: string, dto: AddCartItemDto) {
    const cart = await this.ensureCart(accountId);

    const created = await this.dataSource.transaction(async (manager) => {
      const existing = await manager.findOne(CartItem, {
        where: { cartId: cart.id, inventoryItemId: dto.inventoryItemId },
        lock: { mode: 'pessimistic_write' },
      });
      if (existing) {
        return false;
      }
      const item = await manager.findOne(InventoryItem, {
        where: { id: dto.inventoryItemId },
        relations: { product: true },
      });
      if (!item || !this.isSellable(item)) {
        throw new BadRequestException({
          success: false,
          data: null,
          message: 'Inventory is not available.',
          errorCode: 'INVENTORY_NOT_AVAILABLE',
        });
      }
      await manager.save(
        CartItem,
        manager.create(CartItem, {
          cartId: cart.id,
          inventoryItemId: dto.inventoryItemId,
        }),
      );
      return true;
    });

    return { cart: await this.serializeCart(cart.id), created };
  }

  async removeCartItem(accountId: string, cartItemId: string) {
    const cart = await this.ensureCart(accountId);
    const result = await this.cartItemRepository.delete({
      id: cartItemId,
      cartId: cart.id,
    });
    if (!result.affected) {
      throw this.notFound('Cart item not found.');
    }
    return { deleted: true };
  }

  async listFavorites(accountId: string) {
    const favorites = await this.favoriteRepository.find({
      where: { accountId },
      relations: { product: true },
      order: { createdAt: 'DESC' },
    });
    return {
      favorites: favorites.map((favorite) => ({
        id: favorite.id,
        productId: favorite.productId,
        product: favorite.product
          ? {
              id: favorite.product.id,
              name: favorite.product.name,
              slug: favorite.product.slug,
              status: favorite.product.status,
            }
          : null,
        createdAt: favorite.createdAt,
      })),
    };
  }

  async addFavorite(accountId: string, dto: CreateFavoriteDto) {
    const product = await this.catalogQueryService.getActiveProduct(
      dto.productId,
    );
    let favorite = await this.favoriteRepository.findOne({
      where: { accountId, productId: product.id },
    });
    if (!favorite) {
      favorite = await this.favoriteRepository.save(
        this.favoriteRepository.create({ accountId, productId: product.id }),
      );
    }
    return { favorite: { id: favorite.id, productId: favorite.productId } };
  }

  async removeFavorite(accountId: string, productId: string) {
    const result = await this.favoriteRepository.delete({
      accountId,
      productId,
    });
    return { deleted: Boolean(result.affected) };
  }

  async recordProductView(
    dto: CreateProductViewDto,
    accountId?: string | null,
  ) {
    if (!accountId && !dto.sessionId) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'sessionId is required for anonymous product views.',
        errorCode: 'SESSION_REQUIRED',
      });
    }
    await this.catalogQueryService.getActiveProduct(dto.productId);
    const productView = await this.productViewRepository.save(
      this.productViewRepository.create({
        productId: dto.productId,
        accountId: accountId || null,
        sessionId: accountId ? null : dto.sessionId,
        source: dto.source || null,
      }),
    );
    return { productView: { id: productView.id } };
  }

  async getCartForCheckout(manager: EntityManager, accountId: string) {
    const cart = await manager.findOne(Cart, {
      where: { accountId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!cart) {
      throw this.notFound('Cart not found.');
    }
    const items = await manager.find(CartItem, {
      where: { cartId: cart.id },
      relations: { inventoryItem: { product: true } },
    });
    if (!items.length) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Cart is empty.',
        errorCode: 'EMPTY_CART',
      });
    }
    return { cart, items };
  }

  async clearCart(manager: EntityManager, cartId: string): Promise<void> {
    await manager.delete(CartItem, { cartId });
  }
  /**
   * Xóa khỏi giỏ của tài khoản đúng các dòng chứa tài khoản TikTok đã mua.
   * Dòng khác (khách thêm sau khi tạo đơn) được giữ nguyên.
   */
  async removePurchasedItems(
    manager: EntityManager,
    accountId: string,
    inventoryItemIds: string[],
  ): Promise<void> {
    const ids = [...new Set(inventoryItemIds)];
    if (!ids.length) {
      return;
    }
    const cart = await manager.findOne(Cart, {
      where: { accountId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!cart) {
      return;
    }
    await manager.delete(CartItem, {
      cartId: cart.id,
      inventoryItemId: In(ids),
    });
  }

  async assertCartOwner(accountId: string, cartId: string): Promise<void> {
    const cart = await this.cartRepository.findOne({ where: { id: cartId } });
    if (!cart || cart.accountId !== accountId) {
      throw new ForbiddenException({
        success: false,
        data: null,
        message: 'Cart does not belong to current account.',
        errorCode: 'FORBIDDEN',
      });
    }
  }

  private async ensureCart(accountId: string): Promise<Cart> {
    let cart = await this.cartRepository.findOne({ where: { accountId } });
    if (!cart) {
      cart = await this.cartRepository.save(
        this.cartRepository.create({ accountId }),
      );
    }
    return cart;
  }

  private isSellable(item: InventoryItem): boolean {
    const product = item.product;
    return (
      item.status === InventoryItemStatus.AVAILABLE &&
      Number(item.price) > 0 &&
      Array.isArray(item.previewImages) &&
      item.previewImages.length > 0 &&
      !!product &&
      product.status === ProductStatus.ACTIVE &&
      !product.deletedAt &&
      !product.slug.startsWith('buff-')
    );
  }

  private async serializeCart(cartId: string) {
    const cart = await this.cartRepository.findOne({
      where: { id: cartId },
      relations: { items: { inventoryItem: { product: true } } },
    });
    if (!cart) {
      throw this.notFound('Cart not found.');
    }

    return {
      id: cart.id,
      accountId: cart.accountId,
      items: (cart.items || []).map((item) => {
        const inventory = item.inventoryItem;
        const product = inventory?.product;
        return {
          id: item.id,
          inventoryItemId: item.inventoryItemId,
          price: inventory?.price ?? null,
          isPurchasable: inventory ? this.isSellable(inventory) : false,
          inventoryItem: inventory
            ? {
                previewImages: inventory.previewImages,
                publicMetadata: inventory.publicMetadata,
              }
            : null,
          product: product
            ? {
                id: product.id,
                name: product.name,
                slug: product.slug,
                imageUrl: product.images?.[0] ?? null,
                warrantyDurationDays: product.warrantyDurationDays ?? null,
              }
            : null,
        };
      }),
      updatedAt: cart.updatedAt,
    };
  }

  private notFound(message: string) {
    return new NotFoundException({
      success: false,
      data: null,
      message,
      errorCode: 'NOT_FOUND',
    });
  }
}
