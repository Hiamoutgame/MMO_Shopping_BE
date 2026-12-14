import type { Season } from '../entities/season.entity';

export function toPublicSeason(season: Season) {
  return {
    id: season.id,
    name: season.name,
    slug: season.slug,
    description: season.description ?? null,
    bannerUrl: season.bannerUrl ?? null,
    startDate: season.startDate,
    endDate: season.endDate,
    status: season.status,
  };
}
