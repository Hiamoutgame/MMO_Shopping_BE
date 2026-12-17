import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { createApiResponse } from '../../../common/utils/api-response';
import { QueryListingDto } from '../dto/query-listing.dto';
import { ListingService } from '../services/listing.service';

@ApiTags(SWAGGER_TAGS.CATALOG)
@Controller('v1/listings')
export class ListingController {
  constructor(private readonly listingService: ListingService) {}

  @Get()
  @ApiOperation({ summary: 'Lưới tài khoản TikTok đang bán (public)' })
  async listListings(@Query() query: QueryListingDto) {
    return createApiResponse(await this.listingService.listListings(query));
  }

  @Get(':inventoryItemId')
  @ApiOperation({ summary: 'Chi tiết một tài khoản TikTok đang bán (public)' })
  async getListing(
    @Param('inventoryItemId', ParseUUIDPipe) inventoryItemId: string,
  ) {
    return createApiResponse(
      await this.listingService.getListing(inventoryItemId),
    );
  }
}
