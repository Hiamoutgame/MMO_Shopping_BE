import { Column, Entity, Index } from 'typeorm';
import { AuditableEntity } from '../../../common/base/auditable.entity';

export type InventoryImportFileType = 'TXT' | 'XLSX';

export interface InventoryImportColumnMapping {
  columnIndex: number;
  group: 'payload' | 'publicMetadata' | 'costPrice' | 'price' | 'ignore';
  fieldKey?: string;
}

/** Chỉ lưu schema mapping cột, không bao giờ lưu dữ liệu tài khoản. */
export interface InventoryImportPresetConfig {
  delimiter: string | null;
  hasHeader: boolean;
  sheetName: string | null;
  defaultCostPrice: string | null;
  columnMappings: InventoryImportColumnMapping[];
}

@Entity('inventory_import_presets')
@Index('uq_inventory_import_presets_name', ['name'], { unique: true })
export class InventoryImportPreset extends AuditableEntity {
  @Column({ type: 'varchar', length: 120 })
  name!: string;

  @Column({ name: 'source_name', type: 'varchar', length: 120, nullable: true })
  sourceName?: string | null;

  @Column({ name: 'file_type', type: 'varchar', length: 16 })
  fileType!: InventoryImportFileType;

  @Column({ type: 'jsonb' })
  config!: InventoryImportPresetConfig;

  @Column({ name: 'created_by_account_id', type: 'uuid', nullable: true })
  createdByAccountId?: string | null;
}
