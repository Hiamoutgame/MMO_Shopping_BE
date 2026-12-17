import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { formatMoney } from '../../../common/utils/money';
import { AuditService } from '../../system/services/audit.service';
import {
  CreateImportPresetDto,
  ImportConfigDto,
  QueryImportPresetsDto,
  UpdateImportPresetDto,
} from '../dto/inventory-import.dto';
import {
  InventoryImportPreset,
  InventoryImportPresetConfig,
} from '../entities/inventory-import-preset.entity';
import { validateColumnMappings } from '../utils/inventory-import.util';

@Injectable()
export class InventoryImportPresetService {
  constructor(
    @InjectRepository(InventoryImportPreset)
    private readonly presetRepository: Repository<InventoryImportPreset>,
    private readonly dataSource: DataSource,
    private readonly auditService: AuditService,
  ) {}

  async list(query: QueryImportPresetsDto) {
    const page = query.page || 1;
    const pageSize = query.pageSize || 20;
    const qb = this.presetRepository
      .createQueryBuilder('preset')
      .orderBy('preset.createdAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);
    if (query.fileType) {
      qb.andWhere('preset.fileType = :fileType', { fileType: query.fileType });
    }
    if (query.search) {
      qb.andWhere(
        '(preset.name ILIKE :search OR preset.sourceName ILIKE :search)',
        { search: `%${query.search}%` },
      );
    }
    const [items, total] = await qb.getManyAndCount();
    return {
      items: items.map((item) => this.serialize(item)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async create(
    dto: CreateImportPresetDto,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    const config = this.normalizeConfig(dto.config);
    try {
      const preset = await this.dataSource.transaction(async (manager) => {
        const existing = await manager.findOne(InventoryImportPreset, {
          where: { name: dto.name },
        });
        if (existing) {
          throw this.nameConflict();
        }
        const saved = await manager.save(
          InventoryImportPreset,
          manager.create(InventoryImportPreset, {
            name: dto.name,
            sourceName: dto.sourceName || null,
            fileType: dto.fileType,
            config,
            createdByAccountId: adminAccountId,
          }),
        );
        await this.auditService.log({
          adminAccountId,
          action: 'INVENTORY_IMPORT_PRESET_CREATE',
          targetType: 'InventoryImportPreset',
          targetId: saved.id,
          metadata: {
            name: saved.name,
            sourceName: saved.sourceName ?? null,
            fileType: saved.fileType,
          },
          ipAddress,
          manager,
        });
        return saved;
      });
      return { preset: this.serialize(preset) };
    } catch (error) {
      return this.rethrowMapped(error);
    }
  }

  async update(
    id: string,
    dto: UpdateImportPresetDto,
    adminAccountId: string,
    ipAddress?: string,
  ) {
    const config = dto.config ? this.normalizeConfig(dto.config) : undefined;
    try {
      const preset = await this.dataSource.transaction(async (manager) => {
        const current = await manager.findOne(InventoryImportPreset, {
          where: { id },
          lock: { mode: 'pessimistic_write' },
        });
        if (!current) {
          throw this.notFound();
        }
        const before = this.serialize(current);

        if (dto.name !== undefined && dto.name !== current.name) {
          const duplicate = await manager.findOne(InventoryImportPreset, {
            where: { name: dto.name },
          });
          if (duplicate && duplicate.id !== id) {
            throw this.nameConflict();
          }
          current.name = dto.name;
        }
        if (dto.sourceName !== undefined) {
          current.sourceName = dto.sourceName || null;
        }
        if (dto.fileType !== undefined) {
          current.fileType = dto.fileType;
        }
        if (config) {
          current.config = config;
        }

        const saved = await manager.save(InventoryImportPreset, current);
        await this.auditService.log({
          adminAccountId,
          action: 'INVENTORY_IMPORT_PRESET_UPDATE',
          targetType: 'InventoryImportPreset',
          targetId: id,
          metadata: { before, after: this.serialize(saved) },
          ipAddress,
          manager,
        });
        return saved;
      });
      return { preset: this.serialize(preset) };
    } catch (error) {
      return this.rethrowMapped(error);
    }
  }

  async remove(id: string, adminAccountId: string, ipAddress?: string) {
    await this.dataSource.transaction(async (manager) => {
      const current = await manager.findOne(InventoryImportPreset, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!current) {
        throw this.notFound();
      }
      await manager.remove(InventoryImportPreset, current);
      await this.auditService.log({
        adminAccountId,
        action: 'INVENTORY_IMPORT_PRESET_DELETE',
        targetType: 'InventoryImportPreset',
        targetId: id,
        metadata: { name: current.name, fileType: current.fileType },
        ipAddress,
        manager,
      });
    });
    return { deleted: true };
  }

  /** Validate mapping (tách payload/publicMetadata) và chuẩn hóa để lưu. */
  private normalizeConfig(
    config: ImportConfigDto,
  ): InventoryImportPresetConfig {
    validateColumnMappings(config.columnMappings);
    return {
      delimiter: config.delimiter ?? null,
      hasHeader: config.hasHeader,
      sheetName: config.sheetName ?? null,
      defaultCostPrice:
        config.defaultCostPrice === undefined ||
        config.defaultCostPrice === null
          ? null
          : formatMoney(config.defaultCostPrice),
      columnMappings: [...config.columnMappings]
        .sort((a, b) => a.columnIndex - b.columnIndex)
        .map((mapping) => ({
          columnIndex: mapping.columnIndex,
          group: mapping.group,
          ...(mapping.fieldKey?.trim()
            ? { fieldKey: mapping.fieldKey.trim() }
            : {}),
        })),
    };
  }

  private serialize(preset: InventoryImportPreset) {
    return {
      id: preset.id,
      name: preset.name,
      sourceName: preset.sourceName ?? null,
      fileType: preset.fileType,
      config: preset.config,
      createdByAccountId: preset.createdByAccountId ?? null,
      createdAt: preset.createdAt,
      updatedAt: preset.updatedAt,
    };
  }

  private rethrowMapped(error: unknown): never {
    const candidate = error as {
      code?: string;
      driverError?: { code?: string };
    };
    if (
      candidate?.code === '23505' ||
      candidate?.driverError?.code === '23505'
    ) {
      throw this.nameConflict();
    }
    throw error as Error;
  }

  private nameConflict() {
    return new ConflictException({
      success: false,
      data: null,
      message: 'Tên preset đã tồn tại.',
      errorCode: 'CONFLICT',
    });
  }

  private notFound() {
    return new NotFoundException({
      success: false,
      data: null,
      message: 'Không tìm thấy preset.',
      errorCode: 'NOT_FOUND',
    });
  }
}
