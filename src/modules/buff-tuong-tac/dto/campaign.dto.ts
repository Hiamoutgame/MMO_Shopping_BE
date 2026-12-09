import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsISO8601,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { RequestStatus } from '../enums/request-status.enum';
import { BuffType } from '../enums/buff-type.enum';

// ValidationPipe toàn cục bật enableImplicitConversion nên "10" sẽ bị ép thành 10
// trước khi validate. Giữ nguyên giá trị gốc để @IsInt từ chối chuỗi.
const RawValue = () =>
  Transform(
    ({ obj, key }: { obj: Record<string, unknown>; key: string }) => obj[key],
  );

export class CreateCampaignDto {
  @ApiProperty()
  @IsUUID()
  productId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  seasonId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  slug!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageUrl?: string;

  @ApiProperty({ enum: BuffType })
  @IsEnum(BuffType)
  buffType!: BuffType;

  @ApiPropertyOptional({
    description: 'Platform: tiktok, facebook, instagram, youtube, twitter',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  platform?: string;

  @ApiPropertyOptional({
    description: 'External service ID từ tangtuongtacviet.com',
  })
  @IsOptional()
  @RawValue()
  @IsInt()
  @Min(1)
  externalServiceId?: number;

  @ApiProperty({ description: 'Số lượng tối đa mỗi request' })
  @RawValue()
  @IsInt()
  @Min(1)
  maxQuantityPerOrder!: number;

  @ApiProperty()
  @IsISO8601({ strict: true })
  startTime!: string;

  @ApiProperty()
  @IsISO8601({ strict: true })
  endTime!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  completionConditions?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rewards?: Record<string, any>;
}

// Không có status/productId/slug: status chỉ đổi qua các endpoint lifecycle.
export class UpdateCampaignDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  imageUrl?: string;

  @ApiPropertyOptional({ enum: BuffType })
  @IsOptional()
  @IsEnum(BuffType)
  buffType?: BuffType;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(50)
  platform?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @RawValue()
  @IsInt()
  @Min(1)
  externalServiceId?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @RawValue()
  @IsInt()
  @Min(1)
  maxQuantityPerOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  startTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsISO8601({ strict: true })
  endTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  completionConditions?: Record<string, any>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  rewards?: Record<string, any>;
}

export class JoinCampaignDto {
  @ApiProperty({ description: 'Username hoặc URL TikTok cần buff' })
  @Transform(({ obj, key }: { obj: Record<string, unknown>; key: string }) => {
    const raw = obj[key];
    return typeof raw === 'string' ? raw.trim() : raw;
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  tiktokTarget!: string;

  @ApiProperty({ description: 'Số lượt buff yêu cầu' })
  @RawValue()
  @IsInt()
  @Min(1)
  quantity!: number;

  // Account tham gia luôn lấy từ JWT; field này chỉ được nhận để từ chối khi
  // client cố tham gia thay account khác.
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  accountId?: string;
}

export class UpdateRequestStatusDto {
  @ApiProperty({ enum: RequestStatus })
  @IsEnum(RequestStatus)
  status!: RequestStatus;

  @ApiPropertyOptional({ description: 'Provider order ID for reconciliation' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  externalOrderId?: string;

  @ApiPropertyOptional({ description: 'Ghi chú nội bộ của admin' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
