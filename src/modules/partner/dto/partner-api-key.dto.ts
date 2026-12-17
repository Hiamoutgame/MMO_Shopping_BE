import { Transform, Type } from 'class-transformer';
import {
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
  MinLength,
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

export class CreatePartnerApiKeyDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @IsArray()
  @IsEnum(PartnerScope, { each: true })
  scopes?: PartnerScope[];

  @IsOptional()
  @IsISO8601()
  expiresAt?: string;
}

export class RevokePartnerApiKeyDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  reason?: string;
}

export class QueryAdminPartnerKeysDto {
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
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @Transform(({ obj, key }) =>
    parseQueryBoolean(obj as Record<string, unknown>, key),
  )
  @IsBoolean()
  isActive?: boolean;
}

export class QueryPartnerLogsDto {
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
  @IsUUID()
  apiKeyId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(100)
  @Max(599)
  statusCode?: number;

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}

export class QueryAdminPartnerLogsDto extends QueryPartnerLogsDto {
  @IsOptional()
  @IsUUID()
  accountId?: string;
}
