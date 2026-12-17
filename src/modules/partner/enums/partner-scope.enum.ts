export enum PartnerScope {
  PRODUCTS_READ = 'products:read',
  INVENTORY_READ = 'inventory:read',
  ORDERS_READ = 'orders:read',
  ORDERS_WRITE = 'orders:write',
}

export const ALL_PARTNER_SCOPES: PartnerScope[] = [
  PartnerScope.PRODUCTS_READ,
  PartnerScope.INVENTORY_READ,
  PartnerScope.ORDERS_READ,
  PartnerScope.ORDERS_WRITE,
];
