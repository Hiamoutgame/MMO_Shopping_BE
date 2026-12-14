import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  ParseUUIDPipe,
  UseGuards,
  ValidationPipe,
  Patch,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from '@nestjs/swagger';
import { SeasonsService } from '../services/seasons.service';
import { CreateSeasonDto, UpdateSeasonDto } from '../dto/seasons.dto';
import { Season } from '../entities/season.entity';
import { toPublicSeason } from '../views/public-season.view';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { AdminOnly } from '../../../common/decorators/roles.decorator';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { createApiResponse } from '../../../common/utils/api-response';

@ApiTags(SWAGGER_TAGS.SEASONS)
@Controller('v1/seasons')
export class SeasonsController {
  constructor(private readonly seasonsService: SeasonsService) {}

  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminOnly()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create new season (Admin only)' })
  @ApiResponse({ status: 201, description: 'Season created successfully' })
  async create(@Body(ValidationPipe) dto: CreateSeasonDto): Promise<Season> {
    return this.seasonsService.create(dto);
  }

  @Get()
  @ApiOperation({ summary: 'Get all seasons' })
  @ApiResponse({ status: 200, description: 'List of all seasons' })
  async findAll() {
    const seasons = await this.seasonsService.findAll();
    return createApiResponse(seasons.map(toPublicSeason));
  }

  @Get('active')
  @ApiOperation({ summary: 'Get active seasons' })
  @ApiResponse({ status: 200, description: 'List of active seasons' })
  async findActive() {
    const seasons = await this.seasonsService.findActive();
    return createApiResponse(seasons.map(toPublicSeason));
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get season by ID' })
  @ApiResponse({ status: 200, description: 'Season found' })
  @ApiResponse({ status: 404, description: 'Season not found' })
  async findById(@Param('id', ParseUUIDPipe) id: string) {
    return createApiResponse(
      toPublicSeason(await this.seasonsService.findById(id)),
    );
  }

  @Get('by-slug/:slug')
  @ApiOperation({ summary: 'Get season by slug' })
  @ApiResponse({ status: 200, description: 'Season found' })
  @ApiResponse({ status: 404, description: 'Season not found' })
  async findBySlug(@Param('slug') slug: string) {
    return createApiResponse(
      toPublicSeason(await this.seasonsService.findBySlug(slug)),
    );
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminOnly()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update season (Admin only)' })
  @ApiResponse({ status: 200, description: 'Season updated successfully' })
  async update(
    @Param('id') id: string,
    @Body(ValidationPipe) dto: UpdateSeasonDto,
  ): Promise<Season> {
    return this.seasonsService.update(id, dto);
  }

  @Post(':id/activate')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminOnly()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Activate season (Admin only)' })
  async activate(@Param('id') id: string): Promise<Season> {
    return this.seasonsService.activate(id);
  }

  @Post(':id/pause')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminOnly()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Pause season (Admin only)' })
  async pause(@Param('id') id: string): Promise<Season> {
    return this.seasonsService.pause(id);
  }

  @Post(':id/end')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminOnly()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'End season (Admin only)' })
  async end(@Param('id') id: string): Promise<Season> {
    return this.seasonsService.end(id);
  }

  @Post(':id/archive')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminOnly()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Archive season (Admin only)' })
  async archive(@Param('id') id: string): Promise<Season> {
    return this.seasonsService.archive(id);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @AdminOnly()
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Delete season (Admin only)' })
  async delete(@Param('id') id: string): Promise<void> {
    return this.seasonsService.delete(id);
  }
}
