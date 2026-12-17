import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNumber, Max, Min } from 'class-validator';

export class BuffPricingSettingsDto {
  @ApiProperty({ description: 'Số VND cho 1 USD', example: 26000 })
  @IsInt()
  @Min(1000)
  @Max(1_000_000)
  usdToVnd!: number;

  @ApiProperty({ description: '% cộng thêm trên giá nhập', example: 50 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(1000)
  commissionPercent!: number;
}
