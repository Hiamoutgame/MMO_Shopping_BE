import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { PurchaseService } from '../services/purchase.service';
import {
  CreatePurchaseBatchDto,
  UpdatePurchaseBatchDto,
  CreateCostTierDto,
  UpdateCostTierDto,
} from '../dto/purchase.dto';
import { PurchaseBatch } from '../entities/purchase-batch.entity';
import { CostTier } from '../entities/cost-tier.entity';

@ApiTags(SWAGGER_TAGS.PURCHASE)
@Controller('v1/purchase')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class PurchaseController {
  constructor(private readonly purchaseService: PurchaseService) {}

  @Post('batches')
  @ApiOperation({ summary: 'Tạo lô nhập hàng mới' })
  async createBatch(
    @Body() dto: CreatePurchaseBatchDto,
  ): Promise<PurchaseBatch> {
    return this.purchaseService.createBatch(dto);
  }

  @Get('batches')
  @ApiOperation({ summary: 'Danh sách lô nhập hàng' })
  async findAllBatches(
    @Query('productId') productId?: string,
    @Query('seasonId') seasonId?: string,
  ): Promise<PurchaseBatch[]> {
    if (productId) {
      return this.purchaseService.findBatchesByProduct(productId);
    }
    if (seasonId) {
      return this.purchaseService.findBatchesBySeason(seasonId);
    }
    return this.purchaseService.findAllBatches();
  }

  @Get('batches/:id')
  @ApiOperation({ summary: 'Chi tiết lô nhập hàng' })
  async findBatchById(@Param('id') id: string): Promise<PurchaseBatch> {
    return this.purchaseService.findBatchById(id);
  }

  @Patch('batches/:id')
  @ApiOperation({ summary: 'Cập nhật lô nhập hàng' })
  async updateBatch(
    @Param('id') id: string,
    @Body() dto: UpdatePurchaseBatchDto,
  ): Promise<PurchaseBatch> {
    return this.purchaseService.updateBatch(id, dto);
  }

  @Delete('batches/:id')
  @ApiOperation({ summary: 'Xóa lô nhập hàng' })
  async deleteBatch(@Param('id') id: string): Promise<void> {
    return this.purchaseService.deleteBatch(id);
  }

  @Post('cost-tiers')
  @ApiOperation({ summary: 'Tạo bậc giá vốn theo số lượng' })
  async createCostTier(@Body() dto: CreateCostTierDto): Promise<CostTier> {
    return this.purchaseService.createCostTier(dto);
  }

  @Get('cost-tiers')
  @ApiOperation({ summary: 'Danh sách bậc giá vốn' })
  async findAllCostTiers(
    @Query('productId') productId?: string,
  ): Promise<CostTier[]> {
    if (productId) {
      return this.purchaseService.findCostTiersByProduct(productId);
    }
    return this.purchaseService.findAllCostTiers();
  }

  @Get('cost-tiers/:id')
  @ApiOperation({ summary: 'Chi tiết bậc giá vốn' })
  async findCostTierById(@Param('id') id: string): Promise<CostTier> {
    return this.purchaseService.findCostTierById(id);
  }

  @Patch('cost-tiers/:id')
  @ApiOperation({ summary: 'Cập nhật bậc giá vốn' })
  async updateCostTier(
    @Param('id') id: string,
    @Body() dto: UpdateCostTierDto,
  ): Promise<CostTier> {
    return this.purchaseService.updateCostTier(id, dto);
  }

  @Delete('cost-tiers/:id')
  @ApiOperation({ summary: 'Xóa bậc giá vốn' })
  async deleteCostTier(@Param('id') id: string): Promise<void> {
    return this.purchaseService.deleteCostTier(id);
  }

  @Get('cost-calculations')
  @ApiOperation({ summary: 'Tính giá vốn theo số lượng sản phẩm' })
  async getCostForQuantity(
    @Query('productId') productId: string,
    @Query('quantity') quantity: string,
  ) {
    const cost = await this.purchaseService.getCostForQuantity(
      productId,
      parseInt(quantity, 10),
    );
    return { cost: cost.toFixed(4) };
  }

  @Get('products/:productId/average-cost')
  @ApiOperation({ summary: 'Tính giá vốn trung bình của sản phẩm' })
  async calculateAverageCost(@Param('productId') productId: string) {
    const avgCost = await this.purchaseService.calculateAverageCost(productId);
    return { averageCost: avgCost };
  }
}
