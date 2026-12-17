import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import Decimal from 'decimal.js';
import { PriceTier } from '../entities/price-tier.entity';
import { Product } from '../../catalog/entities/product.entity';
import { Account } from '../../identity/entities/account.entity';
import { Voucher } from '../../commerce/entities/voucher.entity';
import { DiscountType } from '../../commerce/enums/discount-type.enum';

export interface CalculatePriceParams {
  productId: string;
  accountId: string;
  quantity: number;
  couponCode?: string;
}

export interface PriceBreakdownItem {
  step: string;
  description: string;
  type: 'base' | 'discount' | 'floor';
  amount: string;
  discountAmount?: string;
  discountPercentage?: string;
}

export interface PriceCalculationResult {
  basePrice: string;
  finalPrice: string;
  totalDiscount: string;
  discountPercentage: string;
  breakdown: PriceBreakdownItem[];
  priceFloor?: string;
  floorEnforced: boolean;
}

/** `part / whole` as a percentage; 0 when there is no price to discount. */
function percentOf(part: Decimal, whole: Decimal): Decimal {
  return whole.isZero() ? new Decimal(0) : part.div(whole).times(100);
}

@Injectable()
export class PriceEngineService {
  private readonly logger = new Logger(PriceEngineService.name);

  constructor(
    @InjectRepository(Product)
    private productRepo: Repository<Product>,
    @InjectRepository(Account)
    private accountRepo: Repository<Account>,
    @InjectRepository(PriceTier)
    private priceTierRepo: Repository<PriceTier>,
    @InjectRepository(Voucher)
    private voucherRepo: Repository<Voucher>,
  ) {}

  /**
   * CORE PRICING ENGINE
   *
   * Pipeline:
   * 1. Base Price (from Product)
   * 2. Customer Pricing (USER policy for all purchasing accounts)
   * 3. Quantity Tier Discount
   * 4. Coupon Discount
   * 5. Price Floor Enforcement
   *
   * CRITICAL: Discounts are applied SEQUENTIALLY, not additively
   */
  async calculatePrice(
    params: CalculatePriceParams,
  ): Promise<PriceCalculationResult> {
    this.logger.log(`Calculating price for params: ${JSON.stringify(params)}`);

    const breakdown: PriceBreakdownItem[] = [];

    // Step 1: Get Product and validate
    const product = await this.productRepo.findOne({
      where: { id: params.productId },
    });

    if (!product) {
      throw new NotFoundException({
        success: false,
        data: null,
        message: 'Product not found.',
        errorCode: 'NOT_FOUND',
      });
    }

    // Step 2: Get Account and Role
    const account = await this.accountRepo.findOne({
      where: { id: params.accountId },
      relations: { role: true },
    });

    if (!account || !account.role) {
      throw new NotFoundException({
        success: false,
        data: null,
        message: 'Account not found.',
        errorCode: 'NOT_FOUND',
      });
    }

    // Administrative permission does not grant a separate customer price.
    const roleCode = 'USER';

    // Step 3: Determine Base Price
    let currentPrice = new Decimal(product.basePrice || 0);

    breakdown.push({
      step: '1. Base Price',
      description: 'Product base price',
      type: 'base',
      amount: currentPrice.toFixed(4),
    });

    // Step 4: Apply Role-Based Pricing (if exists)
    const rolePriceTier = await this.findApplicablePriceTier(
      params.productId,
      roleCode,
      params.quantity,
    );

    if (rolePriceTier) {
      const tierPrice = new Decimal(rolePriceTier.unitPrice);
      const discount = currentPrice.minus(tierPrice);
      const discountPct = percentOf(discount, currentPrice);

      breakdown.push({
        step: `2. ${roleCode} Price`,
        description: `Role-based pricing for ${roleCode}`,
        type: 'discount',
        amount: tierPrice.toFixed(4),
        discountAmount: discount.toFixed(4),
        discountPercentage: discountPct.toFixed(2),
      });

      currentPrice = tierPrice;
    }

    // Step 5: Apply Quantity Tier Discount
    const quantityTier = await this.findQuantityTier(
      params.productId,
      params.quantity,
      roleCode,
    );

    if (quantityTier) {
      const tierPrice = new Decimal(quantityTier.unitPrice);
      if (tierPrice.lessThan(currentPrice)) {
        const discount = currentPrice.minus(tierPrice);
        const discountPct = percentOf(discount, currentPrice);

        breakdown.push({
          step: '3. Quantity Discount',
          description: `Quantity tier: ${params.quantity} units`,
          type: 'discount',
          amount: tierPrice.toFixed(4),
          discountAmount: discount.toFixed(4),
          discountPercentage: discountPct.toFixed(2),
        });

        currentPrice = tierPrice;
      }
    }

    // Step 6: Apply Coupon Discount
    if (params.couponCode) {
      const coupon = await this.voucherRepo.findOne({
        where: { code: params.couponCode, isActive: true },
      });

      if (coupon && this.isCouponValid(coupon)) {
        currentPrice = this.applyCoupon(coupon, currentPrice, breakdown);
      }
    }

    // Step 10: Enforce Price Floor
    const priceFloor = product.minimumSellingPrice
      ? new Decimal(product.minimumSellingPrice)
      : null;

    let floorEnforced = false;
    if (priceFloor && currentPrice.lessThan(priceFloor)) {
      breakdown.push({
        step: 'Price Floor Enforcement',
        description: 'Price cannot go below minimum selling price',
        type: 'floor',
        amount: priceFloor.toFixed(4),
      });

      currentPrice = priceFloor;
      floorEnforced = true;
    }

    // Calculate totals
    const basePrice = new Decimal(product.basePrice || 0);
    const totalDiscount = basePrice.minus(currentPrice);
    const discountPercentage = percentOf(totalDiscount, basePrice);

    return {
      basePrice: basePrice.toFixed(4),
      finalPrice: currentPrice.toFixed(4),
      totalDiscount: totalDiscount.toFixed(4),
      discountPercentage: discountPercentage.toFixed(2),
      breakdown,
      priceFloor: priceFloor?.toFixed(4),
      floorEnforced,
    };
  }

  private async findApplicablePriceTier(
    productId: string,
    roleCode: string,
    quantity: number,
  ): Promise<PriceTier | null> {
    const query = this.priceTierRepo
      .createQueryBuilder('tier')
      .where('tier.productId = :productId', { productId })
      .andWhere('tier.roleCode = :roleCode', { roleCode })
      .andWhere('tier.isActive = :isActive', { isActive: true })
      .andWhere('tier.quantityFrom <= :quantity', { quantity })
      .andWhere('(tier.quantityTo IS NULL OR tier.quantityTo >= :quantity)', {
        quantity,
      })
      .orderBy('tier.quantityFrom', 'DESC')
      .addOrderBy('tier.createdAt', 'DESC');

    return query.getOne();
  }

  private async findQuantityTier(
    productId: string,
    quantity: number,
    roleCode: string,
  ): Promise<PriceTier | null> {
    // Same as findApplicablePriceTier for now
    return this.findApplicablePriceTier(productId, roleCode, quantity);
  }

  private applyCoupon(
    coupon: Voucher,
    currentPrice: Decimal,
    breakdown: PriceBreakdownItem[],
  ): Decimal {
    let discount = new Decimal(0);

    if (coupon.discountType === DiscountType.PERCENTAGE) {
      discount = currentPrice
        .times(new Decimal(coupon.discountValue || 0))
        .div(100);

      // Apply maximum discount cap if exists
      if (coupon.maximumDiscountAmount) {
        const maxDiscount = new Decimal(coupon.maximumDiscountAmount);
        if (discount.greaterThan(maxDiscount)) {
          discount = maxDiscount;
        }
      }
    } else if (coupon.discountType === DiscountType.FIXED_AMOUNT) {
      discount = new Decimal(coupon.discountValue || 0);
    }
    // A coupon can take the price to zero, never below it.
    discount = Decimal.min(discount, currentPrice);

    const newPrice = currentPrice.minus(discount);
    const discountPct = percentOf(discount, currentPrice);

    breakdown.push({
      step: '7. Coupon Discount',
      description: `Coupon: ${coupon.code}`,
      type: 'discount',
      amount: newPrice.toFixed(4),
      discountAmount: discount.toFixed(4),
      discountPercentage: discountPct.toFixed(2),
    });

    return newPrice;
  }

  private isCouponValid(coupon: Voucher): boolean {
    const now = new Date();

    // Check if coupon is active
    if (!coupon.isActive) {
      return false;
    }

    // Legacy seller-only coupons stay inactive without changing stored data.
    if (
      coupon.applicableRoles?.length &&
      !coupon.applicableRoles.includes('USER')
    ) {
      return false;
    }

    // Check start date
    if (coupon.startsAt && coupon.startsAt > now) {
      return false;
    }

    // Check end date
    if (coupon.endsAt && coupon.endsAt < now) {
      return false;
    }

    // Check usage limit (will be checked in checkout)
    // This is just a preliminary check
    // usageLimit is NOT NULL; 0 means no uses left, exactly as checkout.
    if (coupon.usedCount >= coupon.usageLimit) {
      return false;
    }

    return true;
  }
}
