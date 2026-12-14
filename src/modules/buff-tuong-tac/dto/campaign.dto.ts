import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsISO8601,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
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
  // Bỏ trống thì gói tự tạo sản phẩm ẩn để giữ giá riêng (cần pricePerThousand).
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({
    description: 'Giá bán cho 1.000 lượt, VND, số nguyên dạng chuỗi',
    example: '15000',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[1-9]\d{0,11}$/)
  pricePerThousand?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  seasonId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  name!: string;

  @ApiPropertyOptional({ description: 'Bỏ trống thì tự tạo từ tên' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  slug?: string;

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

  @ApiPropertyOptional({
    description: 'Số lượng tối đa mỗi request, mặc định theo nhà cung cấp',
  })
  @IsOptional()
  @RawValue()
  @IsInt()
  @Min(1)
  maxQuantityPerOrder?: number;

  @ApiPropertyOptional({ description: 'Mặc định là lúc tạo' })
  @IsOptional()
  @IsISO8601({ strict: true })
  startTime?: string;

  @ApiPropertyOptional({ description: 'Mặc định là bán không thời hạn' })
  @IsOptional()
  @IsISO8601({ strict: true })
  endTime?: string;
}

// Không có status/productId/slug: status chỉ đổi qua các endpoint lifecycle.
export class UpdateCampaignDto {
  @ApiPropertyOptional({
    description: 'Giá bán cho 1.000 lượt, VND, số nguyên dạng chuỗi',
    example: '15000',
  })
  @IsOptional()
  @IsString()
  @Matches(/^[1-9]\d{0,11}$/)
  pricePerThousand?: string;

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
