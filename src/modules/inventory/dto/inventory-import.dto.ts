import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { COST_PRICE_REGEX } from './create-inventory-item.dto';

export enum ImportColumnGroup {
  PAYLOAD = 'payload',
  PUBLIC_METADATA = 'publicMetadata',
  COST_PRICE = 'costPrice',
  PRICE = 'price',
  IGNORE = 'ignore',
}

export enum ImportFileType {
  TXT = 'TXT',
  XLSX = 'XLSX',
}

export const MAX_IMPORT_ROWS = 1000;
export const MAX_IMPORT_COLUMNS = 200;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class ImportColumnMappingDto {
  @ApiProperty({ minimum: 0 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(MAX_IMPORT_COLUMNS)
  columnIndex!: number;

  @ApiProperty({ enum: ImportColumnGroup })
  @IsEnum(ImportColumnGroup)
  group!: ImportColumnGroup;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  fieldKey?: string;
}

export class ImportConfigDto {
  @ApiPropertyOptional({ description: 'Delimiter cho file TXT (1..10 ký tự)' })
  @IsOptional()
  @IsString()
  @Length(1, 10)
  delimiter?: string | null;

  @ApiProperty()
  @IsBoolean()
  hasHeader!: boolean;

  @ApiPropertyOptional({ maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  sheetName?: string | null;

  @ApiPropertyOptional({ example: '25000.0000' })
  @IsOptional()
  @Matches(COST_PRICE_REGEX, {
    message: 'defaultCostPrice must be a non-negative decimal string',
  })
  defaultCostPrice?: string | null;

  @ApiProperty({ type: [ImportColumnMappingDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_IMPORT_COLUMNS)
  @ValidateNested({ each: true })
  @Type(() => ImportColumnMappingDto)
  columnMappings!: ImportColumnMappingDto[];
}

export class QueryImportPresetsDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ImportFileType })
  @IsOptional()
  @IsEnum(ImportFileType)
  fileType?: ImportFileType;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  search?: string;
}

export class CreateImportPresetDto {
  @ApiProperty({ minLength: 2, maxLength: 120 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @Length(2, 120)
  name!: string;

  @ApiPropertyOptional({ maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  sourceName?: string;

  @ApiProperty({ enum: ImportFileType })
  @IsEnum(ImportFileType)
  fileType!: ImportFileType;

  @ApiProperty({ type: ImportConfigDto })
  @ValidateNested()
  @Type(() => ImportConfigDto)
  config!: ImportConfigDto;
}

export class UpdateImportPresetDto {
  @ApiPropertyOptional({ minLength: 2, maxLength: 120 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(2, 120)
  name?: string;

  @ApiPropertyOptional({ maxLength: 120, nullable: true })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(120)
  sourceName?: string | null;

  @ApiPropertyOptional({ enum: ImportFileType })
  @IsOptional()
  @IsEnum(ImportFileType)
  fileType?: ImportFileType;

  @ApiPropertyOptional({ type: ImportConfigDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => ImportConfigDto)
  config?: ImportConfigDto;
}

export class ImportRowsBaseDto {
  @ApiProperty({ format: 'uuid', description: 'Kho TikTok nhận tài khoản' })
  @IsUUID()
  productId!: string;

  @ApiProperty({
    type: 'array',
    items: { type: 'array', items: { type: 'string' } },
    description: `Tối đa ${MAX_IMPORT_ROWS} dòng, mỗi dòng là mảng ô dữ liệu`,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_IMPORT_ROWS)
  @IsArray({ each: true })
  rows!: unknown[][];

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_IMPORT_COLUMNS)
  expectedColumnCount?: number;

  @ApiProperty({ type: [ImportColumnMappingDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_IMPORT_COLUMNS)
  @ValidateNested({ each: true })
  @Type(() => ImportColumnMappingDto)
  columnMappings!: ImportColumnMappingDto[];

  @ApiPropertyOptional({ example: '25000.0000' })
  @IsOptional()
  @Matches(COST_PRICE_REGEX, {
    message: 'defaultCostPrice must be a non-negative decimal string',
  })
  defaultCostPrice?: string | null;

  @ApiPropertyOptional({
    example: '120000.0000',
    description: 'Giá bán áp cho dòng không có cột price',
  })
  @IsOptional()
  @Matches(COST_PRICE_REGEX, {
    message: 'defaultPrice must be a non-negative decimal string',
  })
  defaultPrice?: string | null;
}

export class ImportPreviewDto extends ImportRowsBaseDto {}

export class ImportInventoryDto extends ImportRowsBaseDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  presetId?: string;
}
