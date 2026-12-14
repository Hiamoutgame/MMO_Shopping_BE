import type { Package } from '../entities/package.entity';

export function toPublicPackage(pkg: Package) {
  return {
    id: pkg.id,
    seasonId: pkg.seasonId ?? null,
    name: pkg.name,
    slug: pkg.slug,
    description: pkg.description ?? null,
    quantity: pkg.quantity,
    displayPrice: pkg.displayPrice,
    unitPrice: pkg.unitPrice,
    isActive: pkg.isActive,
    startDate: pkg.startDate ?? null,
    endDate: pkg.endDate ?? null,
  };
}
