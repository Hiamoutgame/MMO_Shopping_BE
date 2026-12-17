import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { slugify } from '../../../common/utils/slug';
import { AuditService } from '../../system/services/audit.service';
import { CreateCategoryDto, UpdateCategoryDto } from '../dto/category.dto';
import { CreateProductDto, UpdateProductDto } from '../dto/product.dto';
import {
  QueryAdminCategoryDto,
  QueryCategoryDto,
} from '../dto/query-category.dto';
import {
  QueryAdminProductDto,
  QueryProductDto,
} from '../dto/query-product.dto';
import { Category } from '../entities/category.entity';
import { ProductCategory } from '../entities/product-category.entity';
import { Product } from '../entities/product.entity';
import { CategoryStatus } from '../enums/category-status.enum';
import { ProductStatus } from '../enums/product-status.enum';
import { CatalogQueryService } from './catalog-query.service';

export const FIXED_CATALOG_CATEGORIES = [
  {
    slug: 'san-pham-tiktok',
    name: 'Sản phẩm TikTok',
    description: 'Tài khoản và sản phẩm TikTok',
  },
  {
    slug: 'san-pham-buff-tuong-tac',
    name: 'Sản phẩm Buff tương tác',
    description: 'Dịch vụ tăng tương tác mạng xã hội',
  },
] as const;

const FIXED_CATEGORY_SLUGS = FIXED_CATALOG_CATEGORIES.map((c) => c.slug);

@Injectable()
export class CatalogService {
  constructor(
    @InjectRepository(Category)
    private readonly categoryRepository: Repository<Category>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(ProductCategory)
    private readonly productCategoryRepository: Repository<ProductCategory>,
    private readonly dataSource: DataSource,
    private readonly catalogQuery: CatalogQueryService,
    private readonly auditService: AuditService,
  ) {}

  // ---------------------------------------------------------------------------
  // PUBLIC CATEGORY
  // ---------------------------------------------------------------------------

  async listPublicCategories(query: QueryCategoryDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const includeChildren = query.includeChildren === true;

    const fixedItems = await this.loadFixedCategories(includeChildren);
    const total = fixedItems.length;
    const paged = fixedItems.slice((page - 1) * pageSize, page * pageSize);

    return {
      items: paged,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  private async loadFixedCategories(includeChildren = false) {
    const dbCategories = await this.categoryRepository.find({
      where: {
        slug: In(FIXED_CATEGORY_SLUGS),
        isActive: true,
      },
    });
    const bySlug = new Map(dbCategories.map((c) => [c.slug, c]));

    return FIXED_CATALOG_CATEGORIES.map((fallback) => {
      const found = bySlug.get(fallback.slug);
      if (found) {
        const serialized = this.serializeCategory(found);
        if (includeChildren) {
          serialized.children = [];
        }
        return serialized;
      }
      return {
        id: fallback.slug,
        name: fallback.name,
        slug: fallback.slug,
        status: CategoryStatus.ACTIVE,
        description: fallback.description,
        parentId: null,
        ...(includeChildren ? { children: [] } : {}),
        createdAt: null,
        updatedAt: null,
      };
    });
  }

  // ---------------------------------------------------------------------------
  // PUBLIC PRODUCT
  // ---------------------------------------------------------------------------

  async listPublicProducts(query: QueryProductDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;

    // Chỉ liệt kê Kho có ít nhất 1 tài khoản đang bán (giữ hành vi in-stock).
    if (query.inStock === false) {
      return {
        items: [],
        total: 0,
        page,
        pageSize,
        totalPages: 0,
      };
    }

    const priceFilters: string[] = [];
    const priceParams: Record<string, string> = {};
    if (query.minPrice) {
      priceFilters.push('AND inv.price >= :minPrice');
      priceParams.minPrice = query.minPrice;
    }
    if (query.maxPrice) {
      priceFilters.push('AND inv.price <= :maxPrice');
      priceParams.maxPrice = query.maxPrice;
    }

    const qb = this.productRepository
      .createQueryBuilder('product')
      .where('product.deletedAt IS NULL')
      .andWhere('product.status = :productStatus', {
        productStatus: ProductStatus.ACTIVE,
      })
      .andWhere('product.slug NOT LIKE :buffPrefix', { buffPrefix: 'buff-%' })
      .andWhere(
        `product.id IN (
          SELECT inv.product_id FROM inventory_items inv
          WHERE inv.status = :invStatus AND inv.price > 0 AND cardinality(inv.preview_images) >= 1
            ${priceFilters.join(' ')}
        )`,
        { invStatus: 'AVAILABLE', ...priceParams },
      );

    if (query.categoryId) {
      qb.andWhere(
        'product.id IN (SELECT pc.product_id FROM product_categories pc WHERE pc.category_id = :categoryId)',
        { categoryId: query.categoryId },
      );
    }

    qb.orderBy('product.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    const [products, total] = await qb.getManyAndCount();
    const serialized = await this.serializePublicProducts(products);
    return {
      items: serialized,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async getPublicProduct(productId: string) {
    const product = await this.productRepository.findOne({
      where: { id: productId, status: ProductStatus.ACTIVE },
    });
    if (!product) {
      throw this.notFound('Product not found.');
    }
    const [serialized] = await this.serializePublicProducts([product]);
    return serialized;
  }

  private async serializePublicProducts(products: Product[]) {
    if (!products.length) {
      return [];
    }
    const productIds = products.map((p) => p.id);
    const stats = await this.catalogQuery.getSellableStatsByProduct(productIds);

    const categories = await this.productCategoryRepository.find({
      where: { productId: In(productIds) },
      relations: { category: true },
    });
    const categoryMap = new Map<string, ProductCategory[]>();
    for (const pc of categories) {
      const list = categoryMap.get(pc.productId) || [];
      list.push(pc);
      categoryMap.set(pc.productId, list);
    }

    return products.map((product) => {
      const stat = stats.get(product.id);
      const pcs = categoryMap.get(product.id) || [];
      const activeCategories = pcs
        .filter(
          (pc) => pc.category && !pc.category.deletedAt && pc.category.isActive,
        )
        .map((pc) => pc.category);

      return {
        id: product.id,
        name: product.name,
        slug: product.slug,
        description: product.description,
        imageUrls: product.images,
        minPrice: stat ? stat.minPrice : null,
        totalAvailable: stat ? stat.count : 0,
        warrantyDurationDays: product.warrantyDurationDays ?? null,
        categories: activeCategories.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
        })),
      };
    });
  }

  // ---------------------------------------------------------------------------
  // ADMIN CATEGORY
  // ---------------------------------------------------------------------------

  async listAdminCategories(query: QueryAdminCategoryDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    let items = await this.loadFixedCategories(false);

    if (query.search) {
      const searchLower = query.search.toLowerCase();
      items = items.filter(
        (item) =>
          String(item.name).toLowerCase().includes(searchLower) ||
          String(item.slug).toLowerCase().includes(searchLower),
      );
    }
    if (query.status) {
      items = items.filter((item) => item.status === query.status);
    }

    const total = items.length;
    const paged = items.slice((page - 1) * pageSize, page * pageSize);
    return {
      items: paged,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async getAdminCategory(id: string) {
    const category = await this.categoryRepository.findOne({ where: { id } });
    if (!category) {
      throw this.notFound('Category not found.');
    }
    return { category: this.serializeCategory(category) };
  }

  async createCategory(
    dto: CreateCategoryDto,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    const slug = await this.resolveCategorySlug(
      dto.slug || dto.name,
      undefined,
    );
    await this.assertCategoryParent(dto.parentId || null, undefined);

    const category = await this.categoryRepository.save(
      this.categoryRepository.create({
        name: dto.name,
        slug,
        parentId: dto.parentId || null,
        isActive: dto.status !== CategoryStatus.INACTIVE,
        description: dto.description || null,
      }),
    );
    await this.auditService.log({
      adminAccountId,
      action: 'CATEGORY_CREATE',
      targetType: 'Category',
      targetId: category.id,
      metadata: this.serializeCategory(category),
      ipAddress,
    });
    return { category: this.serializeCategory(category) };
  }

  async updateCategory(
    id: string,
    dto: UpdateCategoryDto,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    const category = await this.categoryRepository.findOne({ where: { id } });
    if (!category) {
      throw this.notFound('Category not found.');
    }
    const before = this.serializeCategory(category);

    if (dto.name !== undefined) {
      category.name = dto.name;
    }
    if (dto.slug !== undefined) {
      category.slug = await this.resolveCategorySlug(dto.slug, id);
    } else if (dto.name !== undefined && !category.slug) {
      category.slug = await this.resolveCategorySlug(dto.name, id);
    }
    if (dto.parentId !== undefined) {
      await this.assertCategoryParent(dto.parentId || null, id);
      category.parentId = dto.parentId || null;
    }
    if (dto.status !== undefined) {
      category.isActive = dto.status === CategoryStatus.ACTIVE;
    }
    if (dto.description !== undefined) {
      category.description = dto.description;
    }

    const saved = await this.categoryRepository.save(category);
    await this.auditService.log({
      adminAccountId,
      action: 'CATEGORY_UPDATE',
      targetType: 'Category',
      targetId: id,
      metadata: {
        before,
        after: this.serializeCategory(saved),
      },
      ipAddress,
    });
    return { category: this.serializeCategory(saved) };
  }

  async deleteCategory(id: string, adminAccountId: string, ipAddress?: string) {
    const category = await this.categoryRepository.findOne({ where: { id } });
    if (!category) {
      throw this.notFound('Category not found.');
    }

    const childCount = await this.categoryRepository.count({
      where: { parentId: id },
    });
    if (childCount > 0) {
      throw new ConflictException({
        success: false,
        data: null,
        message: 'Category còn category con, không thể xóa.',
        errorCode: 'CATEGORY_IN_USE',
      });
    }
    const mappingCount = await this.productCategoryRepository
      .createQueryBuilder('pc')
      .innerJoin('pc.product', 'product')
      .where('pc.categoryId = :categoryId', { categoryId: id })
      .andWhere('product.deletedAt IS NULL')
      .getCount();
    if (mappingCount > 0) {
      throw new ConflictException({
        success: false,
        data: null,
        message: 'Category đang được product sử dụng, không thể xóa.',
        errorCode: 'CATEGORY_IN_USE',
      });
    }

    await this.categoryRepository.softDelete(id);
    await this.auditService.log({
      adminAccountId,
      action: 'CATEGORY_DELETE',
      targetType: 'Category',
      targetId: id,
      metadata: { deletedAt: new Date().toISOString() },
      ipAddress,
    });
    return { deletedAt: new Date().toISOString() };
  }

  private async resolveCategorySlug(raw: string, excludeId?: string) {
    const slug = slugify(raw);
    const existing = await this.categoryRepository.findOne({
      where: { slug },
      withDeleted: true,
    });
    if (existing && existing.id !== excludeId) {
      throw new ConflictException({
        success: false,
        data: null,
        message: 'Slug đã tồn tại.',
        errorCode: 'CONFLICT',
      });
    }
    return slug;
  }

  private async assertCategoryParent(
    parentId: string | null,
    excludeId?: string,
  ) {
    if (!parentId) {
      return;
    }
    if (parentId === excludeId) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Category không thể là parent của chính nó.',
        errorCode: 'CATEGORY_CYCLE',
      });
    }
    const parent = await this.categoryRepository.findOne({
      where: { id: parentId },
    });
    if (!parent) {
      throw this.notFound('Parent category not found.');
    }
    if (excludeId) {
      const descendants = await this.loadDescendantIds(excludeId);
      if (descendants.includes(parentId)) {
        throw new BadRequestException({
          success: false,
          data: null,
          message: 'Không thể đặt descendant làm parent (cycle).',
          errorCode: 'CATEGORY_CYCLE',
        });
      }
    }
  }

  private async loadDescendantIds(categoryId: string): Promise<string[]> {
    const result: string[] = [];
    const queue = [categoryId];
    while (queue.length) {
      const current = queue.shift() as string;
      const children = await this.categoryRepository.find({
        where: { parentId: current },
        select: { id: true },
      });
      for (const child of children) {
        result.push(child.id);
        queue.push(child.id);
      }
    }
    return result;
  }

  // ---------------------------------------------------------------------------
  // ADMIN PRODUCT
  // ---------------------------------------------------------------------------

  async listAdminProducts(query: QueryAdminProductDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const qb = this.productRepository
      .createQueryBuilder('product')
      .where('product.deletedAt IS NULL')
      .andWhere('product.slug NOT LIKE :buffPrefix', { buffPrefix: 'buff-%' });

    if (query.search) {
      qb.andWhere(
        `(LOWER(product.name) LIKE LOWER(:search) OR LOWER(product.slug) LIKE LOWER(:search))`,
        { search: `%${query.search}%` },
      );
    }
    if (query.status) {
      qb.andWhere('product.status = :status', { status: query.status });
    }
    if (query.categoryId) {
      qb.andWhere(
        'product.id IN (SELECT pc.product_id FROM product_categories pc WHERE pc.category_id = :categoryId)',
        { categoryId: query.categoryId },
      );
    }
    qb.orderBy('product.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);
    const [items, total] = await qb.getManyAndCount();
    return {
      items: await this.serializeAdminProducts(items),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async getAdminProduct(id: string) {
    const product = await this.productRepository.findOne({ where: { id } });
    if (!product) {
      throw this.notFound('Product not found.');
    }
    const [serialized] = await this.serializeAdminProducts([product]);
    return { product: serialized };
  }

  async createProduct(
    dto: CreateProductDto,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    const slug = await this.resolveProductSlug(dto.slug || dto.name, undefined);
    let categoryIds = dto.categoryIds || [];
    let primaryCategoryId = dto.primaryCategoryId || null;
    if (dto.primaryCategoryId && !categoryIds.includes(dto.primaryCategoryId)) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'primaryCategoryId phải thuộc categoryIds.',
        errorCode: 'PRIMARY_CATEGORY_INVALID',
      });
    }
    if (!categoryIds.length) {
      const defaultCategory = await this.categoryRepository.findOne({
        where: { slug: 'san-pham-tiktok' },
      });
      if (defaultCategory) {
        categoryIds = [defaultCategory.id];
        primaryCategoryId = defaultCategory.id;
      }
    }
    await this.assertCategoriesExist(categoryIds);

    const product = await this.dataSource.transaction(async (manager) => {
      const saved = await manager.save(
        Product,
        manager.create(Product, {
          name: dto.name,
          slug,
          description: dto.description || null,
          images: dto.imageUrls || null,
          warrantyDurationDays: dto.warrantyDurationDays ?? null,
          status: dto.status || ProductStatus.DRAFT,
        }),
      );
      await this.replaceProductCategories(
        manager,
        saved.id,
        categoryIds,
        primaryCategoryId,
      );
      return saved;
    });

    await this.auditService.log({
      adminAccountId,
      action: 'PRODUCT_CREATE',
      targetType: 'Product',
      targetId: product.id,
      metadata: { id: product.id, name: product.name, slug: product.slug },
      ipAddress,
    });
    const [serialized] = await this.serializeAdminProducts([product]);
    return { product: serialized };
  }

  async updateProduct(
    id: string,
    dto: UpdateProductDto,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    const product = await this.productRepository.findOne({ where: { id } });
    if (!product) {
      throw this.notFound('Product not found.');
    }
    const before = await this.getAdminProductSnapshot(id);

    if (dto.name !== undefined) {
      product.name = dto.name;
    }
    if (dto.slug !== undefined) {
      product.slug = await this.resolveProductSlug(dto.slug, id);
    } else if (dto.name !== undefined && !product.slug) {
      product.slug = await this.resolveProductSlug(dto.name, id);
    }
    if (dto.description !== undefined) {
      product.description = dto.description;
    }
    if (dto.imageUrls !== undefined) {
      product.images = dto.imageUrls;
    }
    if (dto.warrantyDurationDays !== undefined) {
      product.warrantyDurationDays = dto.warrantyDurationDays;
    }
    if (dto.status !== undefined) {
      product.status = dto.status;
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const savedProduct = await manager.save(Product, product);
      if (dto.categoryIds !== undefined) {
        await this.assertCategoriesExist(dto.categoryIds, manager);
        if (
          dto.primaryCategoryId &&
          !dto.categoryIds.includes(dto.primaryCategoryId)
        ) {
          throw new BadRequestException({
            success: false,
            data: null,
            message: 'primaryCategoryId phải thuộc categoryIds.',
            errorCode: 'PRIMARY_CATEGORY_INVALID',
          });
        }
        // primaryCategoryId undefined: giữ primary cũ nếu vẫn thuộc categoryIds mới.
        let primary =
          dto.primaryCategoryId === undefined
            ? await this.getPrimaryCategoryId(id)
            : dto.primaryCategoryId || null;
        if (primary && !dto.categoryIds.includes(primary)) {
          primary = null;
        }
        await this.replaceProductCategories(
          manager,
          savedProduct.id,
          dto.categoryIds,
          primary,
        );
      }
      return savedProduct;
    });

    await this.auditService.log({
      adminAccountId,
      action: 'PRODUCT_UPDATE',
      targetType: 'Product',
      targetId: id,
      metadata: { before, after: await this.getAdminProductSnapshot(id) },
      ipAddress,
    });
    const [serialized] = await this.serializeAdminProducts([saved]);
    return { product: serialized };
  }

  async deleteProduct(id: string, adminAccountId: string, ipAddress?: string) {
    const product = await this.productRepository.findOne({ where: { id } });
    if (!product) {
      throw this.notFound('Product not found.');
    }

    await this.dataSource.transaction(async (manager) => {
      await manager.softDelete(Product, { id });
    });

    await this.auditService.log({
      adminAccountId,
      action: 'PRODUCT_DELETE',
      targetType: 'Product',
      targetId: id,
      metadata: { deletedAt: new Date().toISOString() },
      ipAddress,
    });
    return { deletedAt: new Date().toISOString() };
  }

  private async serializeAdminProducts(products: Product[]) {
    if (!products.length) {
      return [];
    }
    const productIds = products.map((p) => p.id);
    const [availableMap, inventoryMap] = await Promise.all([
      this.catalogQuery.countSellableByProduct(productIds),
      this.catalogQuery.countInventoryByProduct(productIds),
    ]);
    const pcs = await this.productCategoryRepository.find({
      where: { productId: In(productIds) },
      relations: { category: true },
    });

    return products.map((product) => {
      const productPcs = pcs.filter((pc) => pc.productId === product.id);
      const primary = productPcs.find((pc) => pc.isPrimary);
      return {
        id: product.id,
        name: product.name,
        slug: product.slug,
        description: product.description,
        imageUrls: product.images,
        status: product.status,
        primaryCategory: primary?.category
          ? {
              id: primary.category.id,
              name: primary.category.name,
              slug: primary.category.slug,
            }
          : null,
        categories: productPcs
          .map((pc) => pc.category)
          .filter((c) => c !== null)
          .map((c) => ({ id: c.id, name: c.name, slug: c.slug })),
        warrantyDurationDays: product.warrantyDurationDays ?? null,
        availableCount: availableMap.get(product.id) || 0,
        inventoryCount: inventoryMap.get(product.id) || 0,
        createdAt: product.createdAt,
        updatedAt: product.updatedAt,
      };
    });
  }

  private async getPrimaryCategoryId(
    productId: string,
  ): Promise<string | null> {
    const primary = await this.productCategoryRepository.findOne({
      where: { productId, isPrimary: true },
    });
    return primary?.categoryId || null;
  }

  private async replaceProductCategories(
    manager: EntityManager,
    productId: string,
    categoryIds: string[],
    primaryCategoryId: string | null,
  ) {
    await manager.delete(ProductCategory, { productId });
    if (!categoryIds.length) {
      return;
    }
    const rows = categoryIds.map((categoryId) =>
      manager.create(ProductCategory, {
        productId,
        categoryId,
        isPrimary: categoryId === primaryCategoryId,
      }),
    );
    await manager.save(ProductCategory, rows);
  }

  private async assertCategoriesExist(
    categoryIds: string[],
    manager?: EntityManager,
  ) {
    if (!categoryIds.length) {
      return;
    }
    const repository = manager
      ? manager.getRepository(Category)
      : this.categoryRepository;
    const found = await repository.find({ where: { id: In(categoryIds) } });
    if (found.length !== new Set(categoryIds).size) {
      throw this.notFound('Một hoặc nhiều category không tồn tại.');
    }
  }

  private async resolveProductSlug(raw: string, excludeId?: string) {
    const slug = slugify(raw);
    const existing = await this.productRepository.findOne({
      where: { slug },
      withDeleted: true,
    });
    if (existing && existing.id !== excludeId) {
      throw new ConflictException({
        success: false,
        data: null,
        message: 'Slug đã tồn tại.',
        errorCode: 'CONFLICT',
      });
    }
    return slug;
  }

  // ---------------------------------------------------------------------------
  // SERIALIZERS & HELPERS
  // ---------------------------------------------------------------------------

  private serializeCategory(
    category: Category,
    childrenMap?: Map<string, Category[]>,
  ): Record<string, unknown> {
    const children = childrenMap?.get(category.id);
    return {
      id: category.id,
      name: category.name,
      slug: category.slug,
      status: category.isActive
        ? CategoryStatus.ACTIVE
        : CategoryStatus.INACTIVE,
      description: category.description,
      parentId: category.parentId,
      ...(children
        ? { children: children.map((c) => this.serializeCategory(c)) }
        : {}),
      createdAt: category.createdAt,
      updatedAt: category.updatedAt,
    };
  }

  private async getAdminProductSnapshot(id: string) {
    const [serialized] = await this.serializeAdminProducts(
      await this.productRepository.find({ where: { id } }),
    );
    return serialized;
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
