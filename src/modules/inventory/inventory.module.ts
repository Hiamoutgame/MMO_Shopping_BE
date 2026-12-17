import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CryptoService } from '../../common/crypto/crypto.service';
import { CatalogModule } from '../catalog/catalog.module';
import { IdentityModule } from '../identity/identity.module';
import { SystemModule } from '../system/system.module';
import {
  AdminInventoryController,
  AdminInventoryPresetController,
} from './controllers/admin-inventory.controller';
import { InventoryImportPreset } from './entities/inventory-import-preset.entity';
import { InventoryItem } from './entities/inventory-item.entity';
import { InventoryImportPresetService } from './services/inventory-import-preset.service';
import { InventoryImportService } from './services/inventory-import.service';
import { InventoryService } from './services/inventory.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([InventoryItem, InventoryImportPreset]),
    CatalogModule,
    IdentityModule,
    SystemModule,
  ],
  controllers: [AdminInventoryController, AdminInventoryPresetController],
  providers: [
    InventoryService,
    InventoryImportService,
    InventoryImportPresetService,
    CryptoService,
  ],
  exports: [
    TypeOrmModule,
    InventoryService,
    InventoryImportService,
    InventoryImportPresetService,
  ],
})
export class InventoryModule {}
