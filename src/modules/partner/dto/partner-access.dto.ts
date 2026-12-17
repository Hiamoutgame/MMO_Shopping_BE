import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { PartnerScope } from '../enums/partner-scope.enum';

function parseQueryBoolean(obj: Record<string, unknown>, key: string): unknown {
  const raw = obj?.[key];
  if (raw === true || raw === 'true') {
    return true;
  }
  if (raw === false || raw === 'false') {
    return false;
  }
  return raw;
}

export class QueryAdminPartnersDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20;

  @IsOptional()
  @Transform(({ obj, key }) =>
    parseQueryBoolean(obj as Record<string, unknown>, key),
  )
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class UpdatePartnerAccessDto {
  @IsBoolean()
  enabled!: boolean;

  @IsOptional()
  @IsArray()
  @IsEnum(PartnerScope, { each: true })
  allowedScopes?: PartnerScope[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  ipWhitelist?: string[];

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(6000)
  rateLimitPerMinute?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  maxActiveKeys?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;
}

export class UpdateIpWhitelistDto {
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  ipWhitelist!: string[];
}

export class QueryAdminPartnerReportDto {
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}
