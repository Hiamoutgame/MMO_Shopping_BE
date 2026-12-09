export const SWAGGER_TAGS = {
  // User / Public Domains
  AUTH: 'Auth',
  CATALOG: 'Catalog',
  SHOPPING: 'Shopping',
  COMMERCE: 'Commerce',
  FINANCE: 'Finance',
  BUFF_TUONG_TAC: 'Buff Tuong Tac',
  CASHBACK: 'Cashback',
  AUTOMATION: 'Automation',
  SUPPORT: 'Support',
  SEASONS: 'Seasons',
  PRICING: 'Pricing',
  PACKAGES: 'Packages',
  COUPONS: 'Coupons',
  PURCHASE: 'Purchase',

  // Admin Domains
  ADMIN_IDENTITY: 'Admin - Identity',
  ADMIN_CATALOG: 'Admin - Catalog',
  ADMIN_INVENTORY: 'Admin - Inventory',
  ADMIN_COMMERCE: 'Admin - Commerce',
  ADMIN_FINANCE: 'Admin - Finance',
  ADMIN_AUTOMATION: 'Admin - Automation',
  ADMIN_INTEGRATION: 'Admin - Integration',
  ADMIN_SUPPORT: 'Admin - Support',
  ADMIN_ANALYTICS: 'Admin - Analytics',
  ADMIN_SYSTEM: 'Admin - System',
} as const;

export type SwaggerTag = (typeof SWAGGER_TAGS)[keyof typeof SWAGGER_TAGS];

export interface SwaggerTagDefinition {
  name: SwaggerTag;
  description: string;
}

export const SWAGGER_TAG_DEFINITIONS: SwaggerTagDefinition[] = [
  // User / Public Domains
  {
    name: SWAGGER_TAGS.AUTH,
    description: 'Authentication, session management, and email OTP verification',
  },
  {
    name: SWAGGER_TAGS.CATALOG,
    description: 'Public categories, products, variants, and inventory previews',
  },
  {
    name: SWAGGER_TAGS.SHOPPING,
    description: 'Shopping cart, favorites, and product views',
  },
  {
    name: SWAGGER_TAGS.COMMERCE,
    description: 'Checkout, user orders, voucher validation, and product reviews',
  },
  {
    name: SWAGGER_TAGS.FINANCE,
    description: 'User wallet, deposits, wallet transactions, and payment callbacks',
  },
  {
    name: SWAGGER_TAGS.BUFF_TUONG_TAC,
    description: 'Interaction buff campaigns and user buff requests',
  },
  {
    name: SWAGGER_TAGS.CASHBACK,
    description: 'Cashback affiliate links, orders, withdrawals, and referrals',
  },
  {
    name: SWAGGER_TAGS.AUTOMATION,
    description: 'Support-code requests and external tool callbacks',
  },
  {
    name: SWAGGER_TAGS.SUPPORT,
    description: 'User support tickets and warranty claims',
  },
  {
    name: SWAGGER_TAGS.SEASONS,
    description: 'Season and promotional event management',
  },
  {
    name: SWAGGER_TAGS.PRICING,
    description: 'Dynamic price calculation',
  },
  {
    name: SWAGGER_TAGS.PACKAGES,
    description: 'Product bundle packages',
  },
  {
    name: SWAGGER_TAGS.COUPONS,
    description: 'Coupon validation, usage history, and linkages',
  },
  {
    name: SWAGGER_TAGS.PURCHASE,
    description: 'Purchase batches and cost tier management',
  },

  // Admin Domains
  {
    name: SWAGGER_TAGS.ADMIN_IDENTITY,
    description: '[Admin] Accounts, roles, and user activity logs',
  },
  {
    name: SWAGGER_TAGS.ADMIN_CATALOG,
    description: '[Admin] Categories, products, and variants management',
  },
  {
    name: SWAGGER_TAGS.ADMIN_INVENTORY,
    description: '[Admin] Digital inventory items management',
  },
  {
    name: SWAGGER_TAGS.ADMIN_COMMERCE,
    description: '[Admin] Orders, refunds, and vouchers management',
  },
  {
    name: SWAGGER_TAGS.ADMIN_FINANCE,
    description: '[Admin] Balance adjustments, payment transactions, and wallet ledgers',
  },
  {
    name: SWAGGER_TAGS.ADMIN_AUTOMATION,
    description: '[Admin] Support-code requests monitoring and retries',
  },
  {
    name: SWAGGER_TAGS.ADMIN_INTEGRATION,
    description: '[Admin] External integration endpoints and credentials',
  },
  {
    name: SWAGGER_TAGS.ADMIN_SUPPORT,
    description: '[Admin] Support tickets and warranty claims handling',
  },
  {
    name: SWAGGER_TAGS.ADMIN_ANALYTICS,
    description: '[Admin] Profit records and product test campaigns',
  },
  {
    name: SWAGGER_TAGS.ADMIN_SYSTEM,
    description: '[Admin] Dashboard overview, summary reports, and audit logs',
  },
];
