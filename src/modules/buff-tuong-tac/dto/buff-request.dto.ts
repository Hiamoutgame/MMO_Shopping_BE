import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsArray,
  ArrayNotEmpty,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  IsUrl,
  MaxLength,
  Min,
} from 'class-validator';
import { RequestStatus } from '../enums/request-status.enum';

const RawValue = () =>
  Transform(
    ({ obj, key }: { obj: Record<string, unknown>; key: string }) => obj[key],
  );

export class CreateBuffRequestDto {
  @ApiPropertyOptional({
    description: 'Legacy campaign ID. Must match the path.',
  })
  @IsOptional()
  @IsUUID()
  campaignId?: string;

  @ApiProperty({ description: 'Username hoặc URL cần buff' })
  @Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) => {
    const raw = obj[key];
    return typeof raw === 'string' ? raw.trim() : raw;
  })
  @IsString()
  @IsNotEmpty()
  @IsUrl({
    protocols: ['http', 'https'],
    require_protocol: true,
    disallow_auth: true,
  })
  @MaxLength(200)
  targetAccount!: string;

  @ApiPropertyOptional({ description: 'Quantity for a Default service' })
  @IsOptional()
  @RawValue()
  @IsInt()
  @Min(1)
  requestedQuantity?: number;

  @ApiPropertyOptional({ type: [String], description: 'One comment per entry' })
  @RawValue()
  @IsOptional()
  @IsArray()
  @ArrayNotEmpty()
  @IsString({ each: true })
  comments?: string[];

  @ApiPropertyOptional({
    description: 'Platform: tiktok, facebook, instagram, youtube, twitter',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  platform?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  accountId?: string;
}

export class UpdateBuffRequestStatusDto {
  @ApiProperty({ enum: RequestStatus })
  @IsEnum(RequestStatus)
  status!: RequestStatus;

  @ApiPropertyOptional({
    description: 'External order ID từ tangtuongtacviet.com',
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  externalOrderId?: string;

  @ApiPropertyOptional({ description: 'Completed quantity' })
  @IsOptional()
  @RawValue()
  @IsInt()
  @Min(0)
  completedQuantity?: number;

  @ApiPropertyOptional({ description: 'Failed quantity' })
  @IsOptional()
  @RawValue()
  @IsInt()
  @Min(0)
  failedQuantity?: number;

  @ApiPropertyOptional({ description: 'Ghi chú nội bộ của admin' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class BuffRequestResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  campaignId!: string;

  @ApiProperty()
  accountId!: string;

  @ApiPropertyOptional()
  orderId?: string | null;

  @ApiProperty()
  targetAccountHash!: string;

  @ApiProperty()
  requestedQuantity!: number;

  @ApiProperty()
  completedQuantity!: number;

  @ApiProperty()
  failedQuantity!: number;

  @ApiPropertyOptional()
  externalOrderId?: string | null;

  @ApiPropertyOptional()
  platform?: string | null;

  @ApiProperty({ enum: RequestStatus })
  status!: RequestStatus;

  @ApiProperty()
  unitPrice!: string;

  @ApiProperty()
  currency!: string;

  @ApiProperty()
  joinedAt!: Date;

  @ApiPropertyOptional()
  cancelledAt?: Date | null;

  @ApiPropertyOptional()
  metadata?: Record<string, any> | null;
}
