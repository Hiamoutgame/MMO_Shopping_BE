import {
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Ip,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../common/decorators/current-user.decorator';
import { Roles } from '../../../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../../common/guards/roles.guard';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { createApiResponse } from '../../../common/utils/api-response';
import { AdjustBalanceDto } from '../dto/adjust-balance.dto';
import { FinanceService } from '../services/finance.service';

@ApiTags(SWAGGER_TAGS.ADMIN_FINANCE)
@Controller('v1/admin/accounts')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
@ApiBearerAuth()
export class AdminBalanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Post(':id/balance-adjustments')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Admin adjust user wallet balance manually' })
  async adjustBalance(
    @CurrentUser('subject') adminAccountId: string,
    @Param('id', ParseUUIDPipe) targetAccountId: string,
    @Body() dto: AdjustBalanceDto,
    @Headers('idempotency-key') idempotencyKey?: string,
    @Ip() ipAddress?: string,
  ) {
    return createApiResponse(
      await this.financeService.adjustBalance(
        adminAccountId,
        targetAccountId,
        dto,
        idempotencyKey,
        ipAddress,
      ),
    );
  }
}
