import { InventoryItem } from '../entities/inventory-item.entity';

/**
 * Response admin của một đơn vị kho. Không bao giờ chứa `encryptedPayload`
 * hay payload plaintext. `costPrice` chỉ được trả ở API admin.
 */
export function toInventoryAdminResponse(item: InventoryItem) {
  return {
    id: item.id,
    productId: item.productId,
    price: item.price,
    product: item.product
      ? {
          id: item.product.id,
          name: item.product.name,
          slug: item.product.slug,
        }
      : null,
    orderItemId: item.orderItemId,
    status: item.status,
    reservedUntil: item.reservedUntil,
    soldAt: item.soldAt,
    previewImages: item.previewImages ?? [],
    publicMetadata: item.publicMetadata,
    metadata: item.metadata || null,
    costPrice: item.costPrice ?? null,
    encryptionKeyVersion: item.encryptionKeyVersion,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
  };
}
