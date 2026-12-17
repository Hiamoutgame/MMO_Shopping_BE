import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, Like, Not, Repository } from 'typeorm';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { ImageStorageService } from '../../../common/services/image-storage.service';
import { Product } from '../../catalog/entities/product.entity';
import { CatalogQueryService } from '../../catalog/services/catalog-query.service';
import { CostTier } from '../../purchase/entities/cost-tier.entity';
import { PurchaseBatch } from '../../purchase/entities/purchase-batch.entity';
import { PurchaseService } from '../../purchase/services/purchase.service';
import { AuditService } from '../../system/services/audit.service';
import { IdempotencyService } from '../../system/services/idempotency.service';
import { ImportColumnGroup, ImportFileType } from '../dto/inventory-import.dto';
import { InventoryImportPreset } from '../entities/inventory-import-preset.entity';
import { InventoryItem } from '../entities/inventory-item.entity';
import { InventoryItemStatus } from '../enums/inventory-item-status.enum';
import { InventoryImportPresetService } from './inventory-import-preset.service';
import { InventoryImportService } from './inventory-import.service';
import { InventoryService } from './inventory.service';

describe('Inventory module (T127-T130)', () => {
  describe('InventoryService status transitions', () => {
    it('allows only AVAILABLE -> RESERVED -> SOLD and VOID branches', () => {
      const service = Object.create(
        InventoryService.prototype,
      ) as InventoryService;
      expect(() =>
        service['assertTransition'](
          InventoryItemStatus.AVAILABLE,
          InventoryItemStatus.RESERVED,
        ),
      ).not.toThrow();
      expect(() =>
        service['assertTransition'](
          InventoryItemStatus.RESERVED,
          InventoryItemStatus.SOLD,
        ),
      ).not.toThrow();
      expect(() =>
        service['assertTransition'](
          InventoryItemStatus.AVAILABLE,
          InventoryItemStatus.SOLD,
        ),
      ).toThrow(BadRequestException);
    });
  });

  describe('InventoryService costPrice & TikTok-only', () => {
    const createInventoryService = () => {
      const qb = {
        leftJoinAndSelect: jest.fn().mockReturnThis(),
        leftJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      };
      const repo = {
        createQueryBuilder: jest.fn().mockReturnValue(qb),
        findOne: jest.fn(),
        create: jest.fn((data: Record<string, unknown>) => ({
          id: 'inv-1',
          createdAt: new Date('2026-12-15T00:00:00Z'),
          updatedAt: new Date('2026-12-15T00:00:00Z'),
          ...data,
        })),
        save: jest.fn((data: Record<string, unknown>) => Promise.resolve(data)),
      };
      const cryptoService = {
        encryptJson: jest.fn((val: unknown) => `enc:${JSON.stringify(val)}`),
        decryptJson: jest.fn(),
      };
      const catalogQueryService = {
        getActiveTikTokProduct: jest.fn(),
      };
      const auditService = {
        log: jest.fn().mockResolvedValue(undefined),
      };
      const imageStorageService = {
        uploadImages: jest.fn(),
      };

      const service = new InventoryService(
        repo as unknown as Repository<InventoryItem>,
        cryptoService as unknown as CryptoService,
        catalogQueryService as unknown as CatalogQueryService,
        auditService as unknown as AuditService,
        imageStorageService as unknown as ImageStorageService,
      );

      return {
        service,
        repo,
        qb,
        cryptoService,
        catalogQueryService,
        auditService,
        imageStorageService,
      };
    };

    it('findAll filters out buff-* products and exposes costPrice in admin response', async () => {
      const { service, qb } = createInventoryService();
      qb.getManyAndCount.mockResolvedValueOnce([
        [
          {
            id: 'inv-1',
            productId: 'prod-1',
            price: '120000.0000',
            orderItemId: null,
            status: InventoryItemStatus.AVAILABLE,
            reservedUntil: null,
            soldAt: null,
            publicMetadata: {
              followerCount: 100,
              videoCount: 5,
              niche: 'TikTok',
            },
            metadata: null,
            costPrice: '25000.0000',
            encryptedPayload: 'SECRET_ENCRYPTED',
            encryptionKeyVersion: 1,
            createdAt: new Date('2026-12-15T00:00:00Z'),
            updatedAt: new Date('2026-12-15T00:00:00Z'),
          },
        ],
        1,
      ]);

      const res = await service.findAll({ page: 1, pageSize: 20 });

      expect(qb.where).toHaveBeenCalledWith(
        '(product.slug IS NULL OR product.slug NOT LIKE :buffPrefix)',
        { buffPrefix: 'buff-%' },
      );
      expect(res.items[0].costPrice).toBe('25000.0000');
      expect(res.items[0].productId).toBe('prod-1');
      expect(res.items[0].price).toBe('120000.0000');
      expect(res.items[0]).not.toHaveProperty('encryptedPayload');
    });

    it('create saves formatted costPrice and blocks buff-* product', async () => {
      const { service, catalogQueryService } = createInventoryService();
      catalogQueryService.getActiveTikTokProduct.mockResolvedValueOnce({
        id: 'prod-buff',
        slug: 'buff-view-tiktok',
      });

      await expect(
        service.create(
          {
            productId: 'prod-buff',
            price: '100000',
            payload: { username: 'u1' },
            publicMetadata: {
              followerCount: 1,
              videoCount: 1,
              niche: 'TikTok',
            },
            costPrice: '25000',
          },
          'admin-1',
        ),
      ).rejects.toMatchObject({
        response: { errorCode: 'NON_TIKTOK_PRODUCT_NOT_ALLOWED' },
      });

      catalogQueryService.getActiveTikTokProduct.mockResolvedValueOnce({
        id: 'prod-tt',
        name: 'Kho US',
        slug: 'nick-tiktok-us',
      });

      const created = await service.create(
        {
          productId: 'prod-tt',
          price: '120000',
          payload: { username: 'u1', password: 'secret' },
          publicMetadata: { followerCount: 1, videoCount: 1, niche: 'TikTok' },
          costPrice: '25000',
        },
        'admin-1',
      );

      expect(created.inventoryItem.costPrice).toBe('25000.0000');
      expect(created.inventoryItem.price).toBe('120000.0000');
      expect(created.inventoryItem.productId).toBe('prod-tt');
      expect(created.inventoryItem.product).toMatchObject({
        slug: 'nick-tiktok-us',
      });
      expect(created.inventoryItem).not.toHaveProperty('encryptedPayload');
    });

    it('update supports updating costPrice and blocks switching to buff-* product', async () => {
      const { service, repo, catalogQueryService } = createInventoryService();
      repo.findOne.mockResolvedValue({
        id: 'inv-1',
        productId: 'prod-1',
        price: '100000.0000',
        status: InventoryItemStatus.AVAILABLE,
        costPrice: '10000.0000',
        publicMetadata: { followerCount: 0, videoCount: 0, niche: 'TikTok' },
      });

      catalogQueryService.getActiveTikTokProduct.mockResolvedValueOnce({
        id: 'prod-buff',
        slug: 'buff-like',
      });
      await expect(
        service.update('inv-1', { productId: 'prod-buff' }, 'admin-1'),
      ).rejects.toMatchObject({
        response: { errorCode: 'NON_TIKTOK_PRODUCT_NOT_ALLOWED' },
      });

      const updated = await service.update(
        'inv-1',
        { costPrice: '32000.5' },
        'admin-1',
      );
      expect(updated.inventoryItem.costPrice).toBe('32000.5000');
    });

    it('update changes price while AVAILABLE but rejects productId/price change on RESERVED or SOLD with 409', async () => {
      const { service, repo, catalogQueryService } = createInventoryService();
      const base = {
        id: 'inv-1',
        productId: 'prod-1',
        price: '100000.0000',
        costPrice: null,
        publicMetadata: { followerCount: 0, videoCount: 0, niche: 'TikTok' },
      };

      repo.findOne.mockResolvedValueOnce({
        ...base,
        status: InventoryItemStatus.AVAILABLE,
      });
      const updated = await service.update(
        'inv-1',
        { price: '150000' },
        'admin-1',
      );
      expect(updated.inventoryItem.price).toBe('150000.0000');

      for (const status of [
        InventoryItemStatus.RESERVED,
        InventoryItemStatus.SOLD,
      ]) {
        repo.findOne.mockResolvedValueOnce({ ...base, status });
        await expect(
          service.update('inv-1', { price: '150000' }, 'admin-1'),
        ).rejects.toBeInstanceOf(ConflictException);

        repo.findOne.mockResolvedValueOnce({ ...base, status });
        await expect(
          service.update('inv-1', { productId: 'prod-2' }, 'admin-1'),
        ).rejects.toMatchObject({ response: { errorCode: 'CONFLICT' } });
      }
      expect(catalogQueryService.getActiveTikTokProduct).not.toHaveBeenCalled();
      expect(repo.save).toHaveBeenCalledTimes(1);
    });

    it('addPreviewImages appends uploaded URLs for AVAILABLE item and blocks SOLD/RESERVED with 409', async () => {
      const { service, repo, auditService, imageStorageService } =
        createInventoryService();
      repo.findOne.mockResolvedValueOnce({
        id: 'inv-1',
        status: InventoryItemStatus.AVAILABLE,
        previewImages: ['https://cdn/old.webp'],
      });
      imageStorageService.uploadImages.mockResolvedValueOnce([
        'https://cdn/new-1.webp',
        'https://cdn/new-2.webp',
      ]);

      const res = await service.addPreviewImages(
        'inv-1',
        [
          {
            originalname: 'a.webp',
            size: 100,
            buffer: Buffer.from('RIFF\x24\x00\x00\x00WEBP', 'binary'),
          },
        ],
        'admin-1',
        '127.0.0.1',
      );

      expect(res).toEqual({
        inventoryItemId: 'inv-1',
        previewImages: [
          'https://cdn/old.webp',
          'https://cdn/new-1.webp',
          'https://cdn/new-2.webp',
        ],
      });
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'INVENTORY_IMAGES_UPLOAD',
          targetId: 'inv-1',
        }),
      );

      repo.findOne.mockResolvedValueOnce({
        id: 'inv-2',
        status: InventoryItemStatus.SOLD,
        previewImages: [],
      });
      await expect(
        service.addPreviewImages('inv-2', [], 'admin-1'),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('InventoryImportService preview & import', () => {
    const createImportService = () => {
      const manager = {
        create: jest.fn((_e: unknown, data: Record<string, unknown>) => ({
          id: 'item-1',
          createdAt: new Date('2026-12-15T00:00:00Z'),
          updatedAt: new Date('2026-12-15T00:00:00Z'),
          ...data,
        })),
        save: jest.fn((_e: unknown, data: unknown) => Promise.resolve(data)),
      };
      const dataSource = {
        transaction: jest.fn((cb: (m: typeof manager) => Promise<unknown>) =>
          cb(manager),
        ),
      };
      const cryptoService = {
        encryptJson: jest.fn((val: unknown) => `enc:${JSON.stringify(val)}`),
      };
      const auditService = {
        log: jest.fn().mockResolvedValue(undefined),
      };
      const idempotencyService = {
        hash: jest.fn(() => 'hash-123'),
        begin: jest.fn().mockResolvedValue({
          state: 'NEW',
          record: { id: 'idem-1' },
        }),
        complete: jest.fn().mockResolvedValue(undefined),
      };
      const catalogQueryService = {
        getActiveTikTokProduct: jest.fn().mockResolvedValue({
          id: 'prod-1',
          slug: 'tai-khoan-tiktok',
        }),
      };

      const service = new InventoryImportService(
        dataSource as unknown as DataSource,
        cryptoService as unknown as CryptoService,
        auditService as unknown as AuditService,
        idempotencyService as unknown as IdempotencyService,
        catalogQueryService as unknown as CatalogQueryService,
      );

      return {
        service,
        manager,
        dataSource,
        cryptoService,
        auditService,
        idempotencyService,
        catalogQueryService,
      };
    };

    const validMappings = [
      {
        columnIndex: 0,
        group: ImportColumnGroup.PAYLOAD,
        fieldKey: 'username',
      },
      {
        columnIndex: 1,
        group: ImportColumnGroup.PAYLOAD,
        fieldKey: 'password',
      },
      {
        columnIndex: 2,
        group: ImportColumnGroup.PUBLIC_METADATA,
        fieldKey: 'followerCount',
      },
      {
        columnIndex: 3,
        group: ImportColumnGroup.COST_PRICE,
      },
    ];

    it('preview flags column count mismatch without touching DB or audit', async () => {
      const { service, dataSource, auditService } = createImportService();

      const res = await service.preview({
        productId: 'prod-1',
        defaultPrice: '100000',
        expectedColumnCount: 4,
        columnMappings: validMappings,
        rows: [
          ['tik1', 'pass123', '12000', '25000'],
          ['tik2', 'pass456', '500'],
        ],
      });

      expect(res.totalRows).toBe(2);
      expect(res.validCount).toBe(1);
      expect(res.errorCount).toBe(1);
      expect(res.canImport).toBe(false);
      expect(res.errorRows).toHaveLength(1);
      expect(res.errorRows[0].rowIndex).toBe(1);
      expect(res.previewRows[0].payloadMasked).toEqual({
        username: 'tik***',
        password: '***',
      });
      expect(res.previewRows[0].costPrice).toBe('25000.0000');
      expect(dataSource.transaction).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });

    it('rejects sensitive keys mapped to publicMetadata with SENSITIVE_FIELD_IN_PUBLIC_METADATA', async () => {
      const { service } = createImportService();

      await expect(
        service.preview({
          productId: 'prod-1',
          defaultPrice: '100000',
          columnMappings: [
            {
              columnIndex: 0,
              group: ImportColumnGroup.PAYLOAD,
              fieldKey: 'username',
            },
            {
              columnIndex: 1,
              group: ImportColumnGroup.PUBLIC_METADATA,
              fieldKey: 'email_password',
            },
          ],
          rows: [['tik1', 'secret']],
        }),
      ).rejects.toMatchObject({
        response: { errorCode: 'SENSITIVE_FIELD_IN_PUBLIC_METADATA' },
      });
    });

    it('blocks buff-* variant on preview and import', async () => {
      const { service, catalogQueryService } = createImportService();
      catalogQueryService.getActiveTikTokProduct.mockResolvedValue({
        id: 'prod-buff',
        slug: 'buff-follow-tiktok',
      });

      await expect(
        service.preview({
          productId: 'prod-buff',
          defaultPrice: '100000',
          columnMappings: validMappings,
          rows: [['tik1', 'pass1', '100', '20000']],
        }),
      ).rejects.toMatchObject({
        response: { errorCode: 'NON_TIKTOK_PRODUCT_NOT_ALLOWED' },
      });

      await expect(
        service.import(
          {
            productId: 'prod-buff',
            defaultPrice: '100000',
            columnMappings: validMappings,
            rows: [['tik1', 'pass1', '100', '20000']],
          },
          'admin-1',
        ),
      ).rejects.toMatchObject({
        response: { errorCode: 'NON_TIKTOK_PRODUCT_NOT_ALLOWED' },
      });
    });

    it('import rejects mismatched rows with IMPORT_VALIDATION_FAILED', async () => {
      const { service, manager } = createImportService();

      await expect(
        service.import(
          {
            productId: 'prod-1',
            defaultPrice: '100000',
            expectedColumnCount: 4,
            columnMappings: validMappings,
            rows: [['tik1', 'pass1', '100']],
          },
          'admin-1',
        ),
      ).rejects.toMatchObject({
        response: { errorCode: 'IMPORT_VALIDATION_FAILED' },
      });
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('import encrypts payload, hides secrets from response/audit, and saves costPrice', async () => {
      const {
        service,
        manager,
        cryptoService,
        auditService,
        idempotencyService,
      } = createImportService();

      const res = await service.import(
        {
          productId: 'prod-1',
          defaultPrice: '100000',
          presetId: 'preset-1',
          defaultCostPrice: '20000',
          columnMappings: validMappings,
          rows: [
            ['tik1', 'super-secret-1', '15000', ''],
            ['tik2', 'super-secret-2', '3000', '35000'],
          ],
        },
        'admin-1',
        'idem-key-1',
        '127.0.0.1',
      );

      expect(cryptoService.encryptJson).toHaveBeenCalledTimes(2);
      expect(cryptoService.encryptJson).toHaveBeenCalledWith({
        username: 'tik1',
        password: 'super-secret-1',
      });
      expect(res.importedCount).toBe(2);
      const items = res.items as Array<Record<string, unknown>>;
      expect(items[0].costPrice).toBe('20000.0000');
      expect(items[1].costPrice).toBe('35000.0000');
      expect(items[0].price).toBe('100000.0000');
      expect(items[0].productId).toBe('prod-1');
      expect(JSON.stringify(res)).not.toContain('super-secret-1');
      expect(JSON.stringify(res)).not.toContain('encryptedPayload');

      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          adminAccountId: 'admin-1',
          action: 'INVENTORY_BULK_IMPORT',
          targetType: 'Product',
          targetId: 'prod-1',
          metadata: {
            importedCount: 2,
            presetId: 'preset-1',
            hasDefaultCostPrice: true,
            hasDefaultPrice: true,
          },
          manager,
        }),
      );
      expect(idempotencyService.complete).toHaveBeenCalledTimes(1);
    });

    it('import maps a price column, falling back to defaultPrice for empty cells', async () => {
      const { service, manager } = createImportService();
      const mappings = [
        ...validMappings,
        { columnIndex: 4, group: ImportColumnGroup.PRICE },
      ];

      const res = await service.import(
        {
          productId: 'prod-1',
          defaultPrice: '90000',
          columnMappings: mappings,
          rows: [
            ['tik1', 'pass1', '100', '', '150000'],
            ['tik2', 'pass2', '100', '', ''],
          ],
        },
        'admin-1',
      );

      const items = res.items as Array<Record<string, unknown>>;
      expect(items[0].price).toBe('150000.0000');
      expect(items[1].price).toBe('90000.0000');
      expect(manager.save).toHaveBeenCalledTimes(1);
    });

    it('import rejects the whole batch when a row has no price and no defaultPrice', async () => {
      const { service, manager, dataSource } = createImportService();
      const mappings = [
        ...validMappings,
        { columnIndex: 4, group: ImportColumnGroup.PRICE },
      ];

      await expect(
        service.import(
          {
            productId: 'prod-1',
            columnMappings: mappings,
            rows: [
              ['tik1', 'pass1', '100', '', '150000'],
              ['tik2', 'pass2', '100', '', ''],
            ],
          },
          'admin-1',
        ),
      ).rejects.toMatchObject({
        response: { errorCode: 'IMPORT_VALIDATION_FAILED' },
      });
      expect(dataSource.transaction).not.toHaveBeenCalled();
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('import rolls back transaction without audit/idempotency completion if save fails', async () => {
      const { service, manager, auditService, idempotencyService } =
        createImportService();
      manager.save.mockRejectedValueOnce(new Error('DB write failure'));

      await expect(
        service.import(
          {
            productId: 'prod-1',
            defaultPrice: '100000',
            columnMappings: validMappings,
            rows: [['tik1', 'pass1', '100', '25000']],
          },
          'admin-1',
          'idem-key-2',
        ),
      ).rejects.toThrow('DB write failure');

      expect(auditService.log).not.toHaveBeenCalled();
      expect(idempotencyService.complete).not.toHaveBeenCalled();
    });

    it('import returns stored response on Idempotency-Key replay', async () => {
      const { service, idempotencyService, catalogQueryService, manager } =
        createImportService();
      const cached = { importedCount: 1, productId: 'prod-1', items: [] };
      idempotencyService.begin.mockResolvedValueOnce({
        state: 'REPLAY',
        record: { responseBody: cached },
      });

      const res = await service.import(
        {
          productId: 'prod-1',
          defaultPrice: '100000',
          columnMappings: validMappings,
          rows: [['tik1', 'pass1', '100', '25000']],
        },
        'admin-1',
        'idem-replay',
      );

      expect(res).toEqual(cached);
      expect(catalogQueryService.getActiveTikTokProduct).not.toHaveBeenCalled();
      expect(manager.save).not.toHaveBeenCalled();
    });
  });

  describe('InventoryImportPresetService CRUD', () => {
    const createPresetService = () => {
      const qb = {
        orderBy: jest.fn().mockReturnThis(),
        skip: jest.fn().mockReturnThis(),
        take: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      };
      const repo = {
        createQueryBuilder: jest.fn().mockReturnValue(qb),
      };
      const manager = {
        findOne: jest.fn(),
        create: jest.fn((_e: unknown, data: Record<string, unknown>) => ({
          id: 'preset-1',
          createdAt: new Date('2026-12-15T00:00:00Z'),
          updatedAt: new Date('2026-12-15T00:00:00Z'),
          ...data,
        })),
        save: jest.fn((_e: unknown, data: unknown) => Promise.resolve(data)),
        remove: jest.fn().mockResolvedValue(undefined),
      };
      const dataSource = {
        transaction: jest.fn((cb: (m: typeof manager) => Promise<unknown>) =>
          cb(manager),
        ),
      };
      const auditService = {
        log: jest.fn().mockResolvedValue(undefined),
      };

      const service = new InventoryImportPresetService(
        repo as unknown as Repository<InventoryImportPreset>,
        dataSource as unknown as DataSource,
        auditService as unknown as AuditService,
      );

      return { service, qb, manager, auditService };
    };

    const sampleConfig = {
      delimiter: '|',
      hasHeader: false,
      sheetName: null,
      defaultCostPrice: '25000',
      columnMappings: [
        {
          columnIndex: 0,
          group: ImportColumnGroup.PAYLOAD,
          fieldKey: 'username',
        },
        {
          columnIndex: 1,
          group: ImportColumnGroup.PAYLOAD,
          fieldKey: 'password',
        },
      ],
    };

    it('lists presets with fileType and search filter', async () => {
      const { service, qb } = createPresetService();

      const res = await service.list({
        page: 1,
        pageSize: 10,
        fileType: ImportFileType.TXT,
        search: 'Nguồn A',
      });

      expect(qb.andWhere).toHaveBeenCalledWith('preset.fileType = :fileType', {
        fileType: ImportFileType.TXT,
      });
      expect(qb.andWhere).toHaveBeenCalledWith(
        '(preset.name ILIKE :search OR preset.sourceName ILIKE :search)',
        { search: '%Nguồn A%' },
      );
      expect(res.total).toBe(0);
    });

    it('creates preset, rejects duplicate name with 409 ConflictException, and logs audit', async () => {
      const { service, manager, auditService } = createPresetService();
      manager.findOne.mockResolvedValueOnce(null);

      const created = await service.create(
        {
          name: 'Nguồn A',
          sourceName: 'NCC 1',
          fileType: ImportFileType.TXT,
          config: sampleConfig,
        },
        'admin-1',
      );

      expect(created.preset.config.defaultCostPrice).toBe('25000.0000');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'INVENTORY_IMPORT_PRESET_CREATE',
          targetType: 'InventoryImportPreset',
          manager,
        }),
      );

      manager.findOne.mockResolvedValueOnce({ id: 'existing-id' });
      await expect(
        service.create(
          {
            name: 'Nguồn A',
            fileType: ImportFileType.TXT,
            config: sampleConfig,
          },
          'admin-1',
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('updates preset with pessimistic_write lock, checks duplicate name, and logs before/after', async () => {
      const { service, manager, auditService } = createPresetService();
      manager.findOne
        .mockResolvedValueOnce({
          id: 'preset-1',
          name: 'Old Name',
          sourceName: null,
          fileType: ImportFileType.TXT,
          config: sampleConfig,
        })
        .mockResolvedValueOnce(null);

      const updated = await service.update(
        'preset-1',
        { name: 'New Name' },
        'admin-1',
      );

      expect(updated.preset.name).toBe('New Name');
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'INVENTORY_IMPORT_PRESET_UPDATE',
          targetId: 'preset-1',
          manager,
        }),
      );

      manager.findOne
        .mockResolvedValueOnce({ id: 'preset-1', name: 'New Name' })
        .mockResolvedValueOnce({ id: 'preset-2', name: 'Taken' });
      await expect(
        service.update('preset-1', { name: 'Taken' }, 'admin-1'),
      ).rejects.toThrow(ConflictException);
    });

    it('removes preset inside transaction with audit and throws 404 when missing', async () => {
      const { service, manager, auditService } = createPresetService();
      manager.findOne.mockResolvedValueOnce(null);
      await expect(service.remove('missing', 'admin-1')).rejects.toThrow(
        NotFoundException,
      );

      manager.findOne.mockResolvedValueOnce({
        id: 'preset-1',
        name: 'Preset A',
        fileType: ImportFileType.XLSX,
      });
      const res = await service.remove('preset-1', 'admin-1');

      expect(res).toEqual({ deleted: true });
      expect(manager.remove).toHaveBeenCalledTimes(1);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'INVENTORY_IMPORT_PRESET_DELETE',
          targetId: 'preset-1',
          manager,
        }),
      );
    });
  });

  describe('PurchaseService TikTok-only', () => {
    const createPurchaseService = () => {
      const batchRepo = {
        find: jest.fn().mockResolvedValue([]),
      };
      const costTierRepo = {
        find: jest.fn().mockResolvedValue([]),
      };
      const productRepo = {
        findOne: jest.fn(),
      };
      const service = new PurchaseService(
        batchRepo as unknown as Repository<PurchaseBatch>,
        costTierRepo as unknown as Repository<CostTier>,
        productRepo as unknown as Repository<Product>,
      );
      return { service, batchRepo, costTierRepo, productRepo };
    };

    it('blocks buff-* products on createBatch, createCostTier, getCostForQuantity, calculateAverageCost', async () => {
      const { service, productRepo } = createPurchaseService();
      productRepo.findOne.mockResolvedValue({
        id: 'prod-buff',
        slug: 'buff-like-tiktok',
      });

      await expect(
        service.createBatch({
          productId: 'prod-buff',
          batchNumber: 'B1',
          quantity: 10,
          costPerUnit: '1000',
          purchaseDate: new Date(),
        }),
      ).rejects.toMatchObject({
        response: { errorCode: 'NON_TIKTOK_PRODUCT_NOT_ALLOWED' },
      });

      await expect(
        service.createCostTier({
          productId: 'prod-buff',
          quantityFrom: 1,
          costPerUnit: '1000',
        }),
      ).rejects.toMatchObject({
        response: { errorCode: 'NON_TIKTOK_PRODUCT_NOT_ALLOWED' },
      });

      await expect(
        service.getCostForQuantity('prod-buff', 5),
      ).rejects.toMatchObject({
        response: { errorCode: 'NON_TIKTOK_PRODUCT_NOT_ALLOWED' },
      });

      await expect(
        service.calculateAverageCost('prod-buff'),
      ).rejects.toMatchObject({
        response: { errorCode: 'NON_TIKTOK_PRODUCT_NOT_ALLOWED' },
      });
    });

    it('filters buff-* products out of findAllBatches and findAllCostTiers', async () => {
      const { service, batchRepo, costTierRepo } = createPurchaseService();

      await service.findAllBatches();
      await service.findAllCostTiers();

      expect(batchRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { product: { slug: Not(Like('buff-%')) } },
        }),
      );
      expect(costTierRepo.find).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { product: { slug: Not(Like('buff-%')) } },
        }),
      );
    });
  });
});
