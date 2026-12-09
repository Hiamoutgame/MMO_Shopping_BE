import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  Patch,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { PackagesService } from '../services/packages.service';
import {
  CreatePackageDto,
  PackageProductItemDto,
  UpdatePackageDto,
} from '../dto/packages.dto';
import { Package } from '../entities/package.entity';

@ApiTags(SWAGGER_TAGS.PACKAGES)
@Controller('v1/packages')
export class PackagesController {
  constructor(private readonly packagesService: PackagesService) {}

  @Post()
  @ApiOperation({ summary: 'Tạo gói sản phẩm mới' })
  async create(@Body() dto: CreatePackageDto): Promise<Package> {
    return this.packagesService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách tất cả gói sản phẩm' })
  async findAll(): Promise<Package[]> {
    return this.packagesService.findAll();
  }

  @Get('active')
  @ApiOperation({ summary: 'Danh sách gói sản phẩm đang hoạt động' })
  async findActive(@Query('roleCode') roleCode?: string): Promise<Package[]> {
    return this.packagesService.findActive(roleCode);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết gói sản phẩm theo ID' })
  async findById(@Param('id') id: string): Promise<Package> {
    return this.packagesService.findById(id);
  }

  @Get('by-slug/:slug')
  @ApiOperation({ summary: 'Chi tiết gói sản phẩm theo slug' })
  async findBySlug(@Param('slug') slug: string): Promise<Package> {
    return this.packagesService.findBySlug(slug);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật gói sản phẩm' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdatePackageDto,
  ): Promise<Package> {
    return this.packagesService.update(id, dto);
  }

  @Patch(':id/products')
  @ApiOperation({ summary: 'Cập nhật danh sách sản phẩm trong gói' })
  @ApiBody({ type: [PackageProductItemDto] })
  async updateProducts(
    @Param('id') id: string,
    @Body() products: PackageProductItemDto[],
  ): Promise<Package> {
    return this.packagesService.updateProducts(id, products);
  }

  @Post(':id/activate')
  @ApiOperation({ summary: 'Kích hoạt gói sản phẩm' })
  async activate(@Param('id') id: string): Promise<Package> {
    return this.packagesService.activate(id);
  }

  @Post(':id/deactivate')
  @ApiOperation({ summary: 'Tạm ngưng gói sản phẩm' })
  async deactivate(@Param('id') id: string): Promise<Package> {
    return this.packagesService.deactivate(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Xóa gói sản phẩm' })
  async delete(@Param('id') id: string): Promise<void> {
    return this.packagesService.delete(id);
  }
}
