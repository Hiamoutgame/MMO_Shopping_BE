import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  MAX_IMAGE_SIZE_BYTES,
  MAX_INVENTORY_IMAGE_FILES,
  type UploadedImageFile,
} from '../../../common/services/image-storage.service';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { createApiResponse } from '../../../common/utils/api-response';
import { CreateInventoryItemDto } from '../dto/create-inventory-item.dto';
import {
  CreateImportPresetDto,
  ImportInventoryDto,
  ImportPreviewDto,
  QueryImportPresetsDto,
  UpdateImportPresetDto,
} from '../dto/inventory-import.dto';
import { QueryInventoryItemsDto } from '../dto/query-inventory-items.dto';
import { UpdateInventoryItemDto } from '../dto/update-inventory-item.dto';
import { InventoryImportPresetService } from '../services/inventory-import-preset.service';
import { InventoryImportService } from '../services/inventory-import.service';
import { InventoryService } from '../services/inventory.service';

@ApiTags(SWAGGER_TAGS.ADMIN_INVENTORY)
@Controller('v1/admin/inventory-items')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminInventoryController {
  constructor(
    private readonly inventoryService: InventoryService,
    private readonly importService: InventoryImportService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Admin list inventory' })
  async findAll(@Query() query: QueryInventoryItemsDto) {
    return createApiResponse(await this.inventoryService.findAll(query));
  }

  @Post('import/preview')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin preview bulk import (TikTok only)' })
  async previewImport(@Body() dto: ImportPreviewDto) {
    return createApiResponse(await this.importService.preview(dto));
  }

  @Post('import')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Admin bulk import inventory (TikTok only)' })
  async importItems(
    @Body() dto: ImportInventoryDto,
    @CurrentUser('subject') adminAccountId: string,
    @Ip() ipAddress: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return createApiResponse(
      await this.importService.import(
        dto,
        adminAccountId,
        idempotencyKey,
        ipAddress,
      ),
    );
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Admin create inventory item' })
  async create(
    @Body() dto: CreateInventoryItemDto,
    @CurrentUser('subject') adminAccountId: string,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.inventoryService.create(dto, adminAccountId, ipAddress),
    );
  }

  @Get(':id')
  @ApiOperation({ summary: 'Admin get inventory item' })
  async findOne(@Param('id', ParseUUIDPipe) id: string) {
    return createApiResponse(await this.inventoryService.findOne(id));
  }

  @Post(':id/images')
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'files', maxCount: MAX_INVENTORY_IMAGE_FILES },
        { name: 'files[]', maxCount: MAX_INVENTORY_IMAGE_FILES },
      ],
      {
        limits: {
          fileSize: MAX_IMAGE_SIZE_BYTES,
          files: MAX_INVENTORY_IMAGE_FILES,
        },
      },
    ),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        files: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  @ApiOperation({ summary: 'Admin upload preview images for inventory item' })
  async uploadImages(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles()
    uploaded:
      | { files?: UploadedImageFile[]; 'files[]'?: UploadedImageFile[] }
      | undefined,
    @CurrentUser('subject') adminAccountId: string,
    @Ip() ipAddress: string,
  ) {
    const files = [
      ...(uploaded?.files ?? []),
      ...(uploaded?.['files[]'] ?? []),
    ];
    return createApiResponse(
      await this.inventoryService.addPreviewImages(
        id,
        files,
        adminAccountId,
        ipAddress,
      ),
    );
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Admin update inventory item' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInventoryItemDto,
    @CurrentUser('subject') adminAccountId: string,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.inventoryService.update(id, dto, adminAccountId, ipAddress),
    );
  }
}

@ApiTags(SWAGGER_TAGS.ADMIN_INVENTORY)
@Controller('v1/admin/inventory/import-presets')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminInventoryPresetController {
  constructor(private readonly presetService: InventoryImportPresetService) {}

  @Get()
  @ApiOperation({ summary: 'Admin list inventory import presets' })
  async list(@Query() query: QueryImportPresetsDto) {
    return createApiResponse(await this.presetService.list(query));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Admin create inventory import preset' })
  async create(
    @Body() dto: CreateImportPresetDto,
    @CurrentUser('subject') adminAccountId: string,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.presetService.create(dto, adminAccountId, ipAddress),
    );
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Admin update inventory import preset' })
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateImportPresetDto,
    @CurrentUser('subject') adminAccountId: string,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.presetService.update(id, dto, adminAccountId, ipAddress),
    );
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Admin delete inventory import preset' })
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('subject') adminAccountId: string,
    @Ip() ipAddress: string,
  ) {
    return createApiResponse(
      await this.presetService.remove(id, adminAccountId, ipAddress),
    );
  }
}
