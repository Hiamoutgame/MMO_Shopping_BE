import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import { SupportCodeRequestStatus } from '../enums/support-code-request-status.enum';

export class QuerySupportCodeRequestsDto {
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

  @ApiPropertyOptional({ enum: SupportCodeRequestStatus })
  @IsOptional()
  @IsEnum(SupportCodeRequestStatus)
  status?: SupportCodeRequestStatus;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  accountId?: string;
}

export class CreateSupportCodeRequestDto {
  @ApiProperty({ example: 'CODE-123456' })
  @IsString()
  @IsNotEmpty()
  code!: string;

  @ApiProperty({ example: 1, minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  quantity!: number;
}

export class ToolCallbackDto {
  @ApiProperty({ example: 'ext-req-001' })
  @IsString()
  @IsNotEmpty()
  externalRequestId!: string;

  @ApiProperty({ example: true })
  @IsBoolean()
  success!: boolean;

  @ApiPropertyOptional({ type: 'object', additionalProperties: true })
  @IsOptional()
  @IsObject()
  result?: Record<string, unknown>;

  @ApiPropertyOptional({ example: 'Tool execution failed' })
  @IsOptional()
  @IsString()
  errorMessage?: string;

  @ApiPropertyOptional({ description: 'HMAC signature if sent in payload' })
  @IsOptional()
  @IsString()
  signature?: string;
}
