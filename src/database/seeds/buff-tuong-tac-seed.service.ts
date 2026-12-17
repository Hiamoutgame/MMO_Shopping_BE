import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { PriceTier } from '../../modules/pricing/entities/price-tier.entity';
import { PriceRule } from '../../modules/pricing/entities/price-rule.entity';
import { Voucher } from '../../modules/commerce/entities/voucher.entity';
import { Product } from '../../modules/catalog/entities/product.entity';
import { Account } from '../../modules/identity/entities/account.entity';
import { Role } from '../../modules/identity/entities/role.entity';
import { PriceRuleType } from '../../modules/pricing/enums/price-rule-type.enum';
import { DiscountType } from '../../modules/commerce/enums/discount-type.enum';
import * as bcrypt from 'bcryptjs';
import { AccountStatus } from '../../modules/identity/enums/account-status.enum';

@Injectable()
export class BuffTuongTacSeedService {
  private readonly logger = new Logger(BuffTuongTacSeedService.name);

  constructor(
    @InjectRepository(PriceTier)
    private priceTierRepo: Repository<PriceTier>,
    @InjectRepository(PriceRule)
    private priceRuleRepo: Repository<PriceRule>,
    @InjectRepository(Voucher)
    private voucherRepo: Repository<Voucher>,
    @InjectRepository(Product)
    private productRepo: Repository<Product>,
    @InjectRepository(Account)
    private accountRepo: Repository<Account>,
    @InjectRepository(Role)
    private roleRepo: Repository<Role>,
    private dataSource: DataSource,
  ) {}

  async seed(): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      this.logger.log('Starting shop seed...');

      // 1. Create roles if not exists
      let userRole = await manager.findOne(Role, { where: { code: 'USER' } });
      if (!userRole) {
        userRole = manager.create(Role, {
          code: 'USER',
          name: 'User',
          description: 'Regular user',
        });
        await manager.save(Role, userRole);
      }

      let adminRole = await manager.findOne(Role, { where: { code: 'ADMIN' } });
      if (!adminRole) {
        adminRole = manager.create(Role, {
          code: 'ADMIN',
          name: 'Admin',
          description: 'System administrator',
        });
        await manager.save(Role, adminRole);
      }

      // 2. Create demo accounts
      const hashedPassword = await bcrypt.hash('Demo@123456', 10);

      let demoUser = await manager.findOne(Account, {
        where: { email: 'user@demo.com' },
      });
      if (!demoUser) {
        demoUser = manager.create(Account, {
          email: 'user@demo.com',
          passwordHash: hashedPassword,
          name: 'Demo User',
          roleId: userRole.id,
          status: AccountStatus.ACTIVE,
        });
        await manager.save(Account, demoUser);
      }

      // 3. Create demo products
      const products: Product[] = [];
      const productNames = [
        'Facebook Account - 2015',
        'Gmail Account - Aged',
        'Instagram Account - 10K Followers',
        'TikTok Account - Verified',
        'Twitter Account - Premium',
      ];

      for (const name of productNames) {
        let product = await manager.findOne(Product, { where: { name } });
        if (!product) {
          product = manager.create(Product, {
            name,
            slug: name.toLowerCase().replace(/\s+/g, '-'),
            description: `High-quality ${name} for your business needs`,
            basePrice: '50000.0000',
            minimumSellingPrice: '30000.0000',
            isActive: true,
          });
          await manager.save(Product, product);
        }
        products.push(product);
      }

      const now = new Date();
      const promoStart = new Date(now);
      promoStart.setDate(1);
      const promoEnd = new Date(now);
      promoEnd.setMonth(promoEnd.getMonth() + 1);
      promoEnd.setDate(0);

      // 4. Create Price Tiers (Role-based pricing)
      for (const product of products) {
        // USER price
        const userTierExists = await manager.findOne(PriceTier, {
          where: { productId: product.id, roleCode: 'USER' },
        });
        if (!userTierExists) {
          const userTier = manager.create(PriceTier, {
            productId: product.id,
            roleCode: 'USER',
            quantityFrom: 1,
            quantityTo: null,
            unitPrice: '50000.0000',
            isActive: true,
          });
          await manager.save(PriceTier, userTier);
        }

        // Quantity tier: 10+
        const qty10Exists = await manager.findOne(PriceTier, {
          where: { productId: product.id, roleCode: 'USER', quantityFrom: 10 },
        });
        if (!qty10Exists) {
          const qty10Tier = manager.create(PriceTier, {
            productId: product.id,
            roleCode: 'USER',
            quantityFrom: 10,
            quantityTo: 49,
            unitPrice: '45000.0000',
            isActive: true,
          });
          await manager.save(PriceTier, qty10Tier);
        }

        // Quantity tier: 50+
        const qty50Exists = await manager.findOne(PriceTier, {
          where: { productId: product.id, roleCode: 'USER', quantityFrom: 50 },
        });
        if (!qty50Exists) {
          const qty50Tier = manager.create(PriceTier, {
            productId: product.id,
            roleCode: 'USER',
            quantityFrom: 50,
            quantityTo: null,
            unitPrice: '40000.0000',
            isActive: true,
          });
          await manager.save(PriceTier, qty50Tier);
        }
      }

      // 5. Create Promotional Price Rule
      const promoRuleExists = await manager.findOne(PriceRule, {
        where: { name: 'Tết Sale 10%' },
      });
      if (!promoRuleExists) {
        const promoRule = manager.create(PriceRule, {
          name: 'Tết Sale 10%',
          description: 'Giảm giá 10% cho tất cả sản phẩm khuyến mãi',
          ruleType: PriceRuleType.PROMOTION,
          priority: 100,
          isStackable: true,
          discountType: DiscountType.PERCENTAGE,
          discountValue: '10.0000',
          startDate: promoStart,
          endDate: promoEnd,
          isActive: true,
        });
        await manager.save(PriceRule, promoRule);
      }

      // 6. Create Vouchers
      const voucherData = [
        {
          code: 'TET2024',
          name: 'Mã giảm giá Tết',
          discountType: DiscountType.PERCENTAGE,
          discountValue: '15.0000',
          minimumOrderAmount: '100000.0000',
          maximumDiscountAmount: '50000.0000',
          usageLimit: 100,
          perAccountLimit: 1,
          stackable: true,
          priority: 10,
        },
        {
          code: 'GIAMGIA50K',
          name: 'Giảm 50K cho đơn từ 500K',
          discountType: DiscountType.FIXED_AMOUNT,
          discountValue: '50000.0000',
          minimumOrderAmount: '500000.0000',
          usageLimit: 50,
          perAccountLimit: 1,
          stackable: false,
          priority: 20,
        },
      ];

      for (const voucherInfo of voucherData) {
        let voucher = await manager.findOne(Voucher, {
          where: { code: voucherInfo.code },
        });
        if (!voucher) {
          voucher = manager.create(Voucher, {
            ...voucherInfo,
            startsAt: promoStart,
            endsAt: promoEnd,
            isActive: true,
            usedCount: 0,
            applicableRoles: ['USER'],
          });
          await manager.save(Voucher, voucher);
        }
      }

      this.logger.log('✅ shop seed completed!');
      this.logger.log('Demo accounts:');
      this.logger.log('  - User: user@demo.com / Demo@123456');
      this.logger.log('  - 2 Vouchers created');
    });
  }
}
