import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IntegrationAuthType } from '../enums/integration-auth-type.enum';

export class QueryIntegrationEndpointsDto {
  @ApiPropertyOptional({ default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === 'true' || value === true) return true;
    if (value === 'false' || value === false) return false;
    return value as boolean;
  })
  @IsBoolean()
  active?: boolean;
}

export class CreateIntegrationEndpointDto {
  @ApiProperty({ example: 'TOOL_V1', maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  code!: string;

  @ApiProperty({ example: 'External Automation Tool', maxLength: 255 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty({ example: 'https://tool.example.com', maxLength: 500 })
  @IsUrl({ require_tld: false })
  @MaxLength(500)
  baseUrl!: string;

  @ApiPropertyOptional({ example: '/api/submit', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  submitPath?: string;

  @ApiPropertyOptional({ example: '/api/callback', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  callbackPath?: string;

  @ApiProperty({ enum: IntegrationAuthType })
  @IsEnum(IntegrationAuthType)
  authType!: IntegrationAuthType;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  credentials?: Record<string, unknown>;

  @ApiProperty({ example: 10000, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  timeoutMs!: number;

  @ApiProperty({ example: 1, minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  priority!: number;

  @ApiProperty({ example: true })
  @IsBoolean()
  active!: boolean;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

export class UpdateIntegrationEndpointDto {
  @ApiPropertyOptional({
    example: 'External Automation Tool v2',
    maxLength: 255,
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional({
    example: 'https://tool-v2.example.com',
    maxLength: 500,
  })
  @IsOptional()
  @IsUrl({ require_tld: false })
  @MaxLength(500)
  baseUrl?: string;

  @ApiPropertyOptional({ example: '/api/v2/submit', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  submitPath?: string;

  @ApiPropertyOptional({ example: '/api/v2/callback', maxLength: 255 })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  callbackPath?: string;

  @ApiPropertyOptional({ enum: IntegrationAuthType })
  @IsOptional()
  @IsEnum(IntegrationAuthType)
  authType?: IntegrationAuthType;

  @ApiPropertyOptional({ example: 15000, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  timeoutMs?: number;

  @ApiPropertyOptional({ example: 2, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  priority?: number;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}

export class RotateCredentialsDto {
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    example: { apiKey: 'new-secret-key' },
  })
  @IsObject()
  credentials!: Record<string, unknown>;
}

export class TestIntegrationEndpointDto {
  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  samplePayload?: Record<string, unknown>;
}
