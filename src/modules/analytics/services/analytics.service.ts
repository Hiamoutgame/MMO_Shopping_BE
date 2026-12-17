import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import Decimal from 'decimal.js';
import { ProfitRecord } from '../entities/profit-record.entity';

export interface CreateProfitRecordDto {
  orderId: string;
  productId: string;
  sellerId?: string;
  quantity: number;
  revenue: string;
  cost: string;
}

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(
    @InjectRepository(ProfitRecord)
    private profitRepo: Repository<ProfitRecord>,
  ) {}

  async createProfitRecord(dto: CreateProfitRecordDto): Promise<ProfitRecord> {
    const revenue = new Decimal(dto.revenue);
    const cost = new Decimal(dto.cost);
    const profit = revenue.minus(cost);
    const profitMargin = revenue.greaterThan(0)
      ? profit.div(revenue).times(100)
      : new Decimal(0);

    const record = this.profitRepo.create({
      ...dto,
      profit: profit.toFixed(4),
      profitMargin: profitMargin.toFixed(2),
      recordedAt: new Date(),
    });

    return this.profitRepo.save(record);
  }

  async findAllProfitRecords(): Promise<ProfitRecord[]> {
    return this.profitRepo.find({
      relations: { product: true },
      order: { recordedAt: 'DESC' },
    });
  }

  async findProfitRecordsByProduct(productId: string): Promise<ProfitRecord[]> {
    return this.profitRepo.find({
      where: { productId },
      relations: { product: true },
      order: { recordedAt: 'DESC' },
    });
  }

  async findProfitRecordsBySeller(sellerId: string): Promise<ProfitRecord[]> {
    return this.profitRepo.find({
      where: { sellerId },
      relations: { product: true },
      order: { recordedAt: 'DESC' },
    });
  }

  async getProfitSummary(
    startDate?: Date,
    endDate?: Date,
  ): Promise<{
    totalRevenue: string;
    totalCost: string;
    totalProfit: string;
    averageMargin: string;
    recordCount: number;
  }> {
    const query = this.profitRepo.createQueryBuilder('record');

    if (startDate && endDate) {
      query.where('record.recordedAt BETWEEN :startDate AND :endDate', {
        startDate,
        endDate,
      });
    } else if (startDate) {
      query.where('record.recordedAt >= :startDate', { startDate });
    } else if (endDate) {
      query.where('record.recordedAt <= :endDate', { endDate });
    }

    const records = await query.getMany();

    if (records.length === 0) {
      return {
        totalRevenue: '0.0000',
        totalCost: '0.0000',
        totalProfit: '0.0000',
        averageMargin: '0.00',
        recordCount: 0,
      };
    }

    const totalRevenue = records.reduce(
      (sum, r) => sum.plus(new Decimal(r.revenue)),
      new Decimal(0),
    );

    const totalCost = records.reduce(
      (sum, r) => sum.plus(new Decimal(r.cost)),
      new Decimal(0),
    );

    const totalProfit = records.reduce(
      (sum, r) => sum.plus(new Decimal(r.profit)),
      new Decimal(0),
    );

    const averageMargin = records
      .reduce((sum, r) => sum.plus(new Decimal(r.profitMargin)), new Decimal(0))
      .div(records.length);

    return {
      totalRevenue: totalRevenue.toFixed(4),
      totalCost: totalCost.toFixed(4),
      totalProfit: totalProfit.toFixed(4),
      averageMargin: averageMargin.toFixed(2),
      recordCount: records.length,
    };
  }
}
