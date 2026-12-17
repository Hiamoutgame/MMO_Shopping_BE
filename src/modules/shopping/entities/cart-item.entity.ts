import { Column, Entity, JoinColumn, ManyToOne, Unique } from 'typeorm';
import { AuditableEntity } from '../../../common/base/auditable.entity';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { Cart } from './cart.entity';

@Entity('cart_items')
@Unique('uq_cart_items_cart_inventory_item', ['cartId', 'inventoryItemId'])
export class CartItem extends AuditableEntity {
  @Column({ name: 'cart_id', type: 'uuid' })
  cartId!: string;

  @ManyToOne(() => Cart, (cart) => cart.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'cart_id' })
  cart!: Cart;

  @Column({ name: 'inventory_item_id', type: 'uuid' })
  inventoryItemId!: string;

  @ManyToOne(() => InventoryItem, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'inventory_item_id' })
  inventoryItem!: InventoryItem;
}
