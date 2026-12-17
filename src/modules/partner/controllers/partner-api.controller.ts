import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { createApiResponse } from '../../../common/utils/api-response';
import {
  PartnerAuth,
  type PartnerAuthContext,
  RequirePartnerScope,
} from '../decorators/require-partner-scope.decorator';
import {
  CreatePartnerOrderDto,
  QueryPartnerInventoryDto,
  QueryPartnerOrdersDto,
  QueryPartnerProductsDto,
} from '../dto/partner-commerce.dto';
import { PartnerScope } from '../enums/partner-scope.enum';
import { PartnerApiKeyGuard } from '../guards/partner-api-key.guard';
import { PartnerRequestLogInterceptor } from '../interceptors/partner-request-log.interceptor';
import { PartnerCommerceService } from '../services/partner-commerce.service';
import { buildPartnerOpenApiSpec } from '../utils/partner-openapi.util';

@ApiTags(SWAGGER_TAGS.PARTNER)
@ApiSecurity('partner-api-key')
@Controller('v1/partner')
@UseInterceptors(PartnerRequestLogInterceptor)
export class PartnerApiController {
  constructor(
    private readonly partnerCommerceService: PartnerCommerceService,
  ) {}

  @Get('docs')
  @ApiOperation({
    summary: 'Public OpenAPI 3.0.3 specification for Partner API V1',
  })
  getDocs() {
    return createApiResponse(buildPartnerOpenApiSpec());
  }

  @Get('products')
  @UseGuards(PartnerApiKeyGuard)
  @RequirePartnerScope(PartnerScope.PRODUCTS_READ)
  @ApiOperation({ summary: 'List active TikTok AUTO products for partners' })
  async listProducts(@Query() query: QueryPartnerProductsDto) {
    return createApiResponse(
      await this.partnerCommerceService.listProducts(query),
    );
  }

  @Get('inventory')
  @UseGuards(PartnerApiKeyGuard)
  @RequirePartnerScope(PartnerScope.INVENTORY_READ)
  @ApiOperation({ summary: 'List available inventory units for partners' })
  async listInventory(@Query() query: QueryPartnerInventoryDto) {
    return createApiResponse(
      await this.partnerCommerceService.listAvailableInventory(query),
    );
  }

  @Post('orders')
  @UseGuards(PartnerApiKeyGuard)
  @RequirePartnerScope(PartnerScope.ORDERS_WRITE)
  @ApiOperation({ summary: 'Place a synchronous wallet-paid partner order' })
  async createOrder(
    @PartnerAuth() auth: PartnerAuthContext,
    @Body() dto: CreatePartnerOrderDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return createApiResponse(
      await this.partnerCommerceService.createOrder(auth, dto, idempotencyKey),
    );
  }

  @Get('orders')
  @UseGuards(PartnerApiKeyGuard)
  @RequirePartnerScope(PartnerScope.ORDERS_READ)
  @ApiOperation({ summary: 'List orders created via Partner API' })
  async listOrders(
    @PartnerAuth() auth: PartnerAuthContext,
    @Query() query: QueryPartnerOrdersDto,
  ) {
    return createApiResponse(
      await this.partnerCommerceService.listOrders(auth.accountId, query),
    );
  }

  @Get('orders/:id')
  @UseGuards(PartnerApiKeyGuard)
  @RequirePartnerScope(PartnerScope.ORDERS_READ)
  @ApiOperation({ summary: 'Get detail of a partner order' })
  async getOrder(
    @PartnerAuth() auth: PartnerAuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return createApiResponse(
      await this.partnerCommerceService.getOrder(auth.accountId, id),
    );
  }

  @Get('orders/:id/delivery')
  @UseGuards(PartnerApiKeyGuard)
  @RequirePartnerScope(PartnerScope.ORDERS_READ)
  @ApiOperation({
    summary:
      'Decrypt and return delivered credentials for a completed partner order',
  })
  async getOrderDelivery(
    @PartnerAuth() auth: PartnerAuthContext,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    res.setHeader('Cache-Control', 'no-store');
    return createApiResponse(
      await this.partnerCommerceService.getOrderDelivery(auth.accountId, id),
    );
  }
}
