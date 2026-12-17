import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { CatalogQueryService } from '../../catalog/services/catalog-query.service';
import { AuditService } from '../../system/services/audit.service';
import { IdempotencyService } from '../../system/services/idempotency.service';
import {
  ImportInventoryDto,
  ImportPreviewDto,
} from '../dto/inventory-import.dto';
import { InventoryItem } from '../entities/inventory-item.entity';
import { InventoryItemStatus } from '../enums/inventory-item-status.enum';
import { analyzeImportRows, maskPayload } from '../utils/inventory-import.util';
import { toInventoryAdminResponse } from '../utils/inventory-response';
import { assertTikTokProductSlug } from '../utils/tiktok-product';

const PREVIEW_ROW_LIMIT = 5;
const IMPORT_IDEMPOTENCY_SCOPE = 'admin-inventory-import';

@Injectable()
export class InventoryImportService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly cryptoService: CryptoService,
    private readonly auditService: AuditService,
    private readonly idempotencyService: IdempotencyService,
    private readonly catalogQueryService: CatalogQueryService,
  ) {}

  /** Chỉ validate, KHÔNG ghi DB, KHÔNG ghi audit, KHÔNG log rows. */
  async preview(dto: ImportPreviewDto) {
    const analysis = analyzeImportRows(dto);
    await this.assertTikTokProduct(dto.productId);

    return {
      totalRows: analysis.rows.length,
      validCount: analysis.validCount,
      errorCount: analysis.errorCount,
      expectedColumnCount: analysis.expectedColumnCount,
      canImport: analysis.errorCount === 0,
      previewRows: analysis.rows.slice(0, PREVIEW_ROW_LIMIT).map((row) => ({
        rowIndex: row.rowIndex,
        valid: row.valid,
        columnCount: row.columnCount,
        payloadKeys: Object.keys(row.payload),
        payloadMasked: maskPayload(row.payload),
        publicMetadata: row.publicMetadata,
        costPrice: row.costPrice,
        price: row.price,
        errors: row.errors,
      })),
      errorRows: analysis.rows
        .filter((row) => !row.valid)
        .map((row) => ({
          rowIndex: row.rowIndex,
          columnCount: row.columnCount,
          errors: row.errors,
        })),
    };
  }

  /** Toàn bộ lô chạy trong 1 transaction: lỗi giữa chừng thì rollback hết. */
  async import(
    dto: ImportInventoryDto,
    adminAccountId: string,
    idempotencyKey?: string,
    ipAddress?: string,
  ) {
    const analysis = analyzeImportRows(dto);
    if (analysis.errorCount > 0) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: `Dữ liệu import có ${analysis.errorCount} dòng lỗi (lệch số cột hoặc thiếu trường bắt buộc).`,
        errorCode: 'IMPORT_VALIDATION_FAILED',
      });
    }

    return this.dataSource.transaction(async (manager) => {
      let idempotencyRecord:
        Awaited<ReturnType<IdempotencyService['begin']>>['record'] | null =
        null;
      if (idempotencyKey) {
        const idempotency = await this.idempotencyService.begin(
          manager,
          IMPORT_IDEMPOTENCY_SCOPE,
          idempotencyKey,
          this.idempotencyService.hash(dto),
          adminAccountId,
        );
        if (idempotency.state === 'REPLAY') {
          return idempotency.record.responseBody as Record<string, unknown>;
        }
        idempotencyRecord = idempotency.record;
      }

      await this.assertTikTokProduct(dto.productId);

      const entities = analysis.rows.map((row) =>
        manager.create(InventoryItem, {
          productId: dto.productId,
          price: row.price as string,
          encryptedPayload: this.cryptoService.encryptJson(row.payload),
          encryptionKeyVersion: 1,
          previewImages: [],
          publicMetadata: row.publicMetadata,
          metadata: null,
          costPrice: row.costPrice,
          status: InventoryItemStatus.AVAILABLE,
        }),
      );
      const saved = await manager.save(InventoryItem, entities);

      await this.auditService.log({
        adminAccountId,
        action: 'INVENTORY_BULK_IMPORT',
        targetType: 'Product',
        targetId: dto.productId,
        // Tuyệt đối không ghi rows hay payload vào audit.
        metadata: {
          importedCount: saved.length,
          presetId: dto.presetId ?? null,
          hasDefaultCostPrice:
            dto.defaultCostPrice !== undefined && dto.defaultCostPrice !== null,
          hasDefaultPrice:
            dto.defaultPrice !== undefined && dto.defaultPrice !== null,
        },
        ipAddress,
        manager,
      });

      const response = {
        importedCount: saved.length,
        productId: dto.productId,
        items: saved.map((item) => toInventoryAdminResponse(item)),
      };
      if (idempotencyRecord) {
        await this.idempotencyService.complete(
          manager,
          idempotencyRecord,
          response,
        );
      }
      return response;
    });
  }

  private async assertTikTokProduct(productId: string) {
    const product =
      await this.catalogQueryService.getActiveTikTokProduct(productId);
    assertTikTokProductSlug(product.slug);
  }
}
