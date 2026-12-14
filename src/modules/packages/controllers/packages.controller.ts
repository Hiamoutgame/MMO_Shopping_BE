import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  Patch,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { Roles } from '../../../common/decorators/roles.decorator';
import { createApiResponse } from '../../../common/utils/api-response';
import { PackagesService } from '../services/packages.service';
import {
  CreatePackageDto,
  PackageProductItemDto,
  UpdatePackageDto,
} from '../dto/packages.dto';
import { Package } from '../entities/package.entity';
import { toPublicPackage } from '../views/public-package.view';

@ApiTags(SWAGGER_TAGS.PACKAGES)
@Controller('v1/packages')
export class PackagesController {
  constructor(private readonly packagesService: PackagesService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Tạo gói sản phẩm mới' })
  async create(@Body() dto: CreatePackageDto): Promise<Package> {
    return this.packagesService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Danh sách tất cả gói sản phẩm' })
  async findAll() {
    const packages = await this.packagesService.findAll();
    return createApiResponse(packages.map(toPublicPackage));
  }

  @Get('active')
  @ApiOperation({ summary: 'Danh sách gói sản phẩm đang hoạt động' })
  async findActive(@Query('roleCode') roleCode?: string) {
    const packages = await this.packagesService.findActive(roleCode);
    return createApiResponse(packages.map(toPublicPackage));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết gói sản phẩm theo ID' })
  async findById(@Param('id', ParseUUIDPipe) id: string) {
    return createApiResponse(
      toPublicPackage(await this.packagesService.findById(id)),
    );
  }

  @Get('by-slug/:slug')
  @ApiOperation({ summary: 'Chi tiết gói sản phẩm theo slug' })
  async findBySlug(@Param('slug') slug: string) {
    return createApiResponse(
      toPublicPackage(await this.packagesService.findBySlug(slug)),
    );
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cập nhật gói sản phẩm' })
  async update(
    @Param('id') id: string,
    @Body() dto: UpdatePackageDto,
  ): Promise<Package> {
    return this.packagesService.update(id, dto);
  }

  @Patch(':id/products')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cập nhật danh sách sản phẩm trong gói' })
  @ApiBody({ type: [PackageProductItemDto] })
  async updateProducts(
    @Param('id') id: string,
    @Body() products: PackageProductItemDto[],
  ): Promise<Package> {
    return this.packagesService.updateProducts(id, products);
  }

  @Post(':id/activate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Kích hoạt gói sản phẩm' })
  async activate(@Param('id') id: string): Promise<Package> {
    return this.packagesService.activate(id);
  }

  @Post(':id/deactivate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Tạm ngưng gói sản phẩm' })
  async deactivate(@Param('id') id: string): Promise<Package> {
    return this.packagesService.deactivate(id);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Xóa gói sản phẩm' })
  async delete(@Param('id') id: string): Promise<void> {
    return this.packagesService.delete(id);
  }
}
