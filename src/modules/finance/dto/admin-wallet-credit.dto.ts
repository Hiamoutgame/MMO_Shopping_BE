import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { Matches } from 'class-validator';

export class AdminWalletCreditDto {
  @ApiProperty({ example: '50000' })
  @Transform(
    ({ obj, key }: { obj: Record<string, unknown>; key: string }) => obj[key],
  )
  @Matches(/^[1-9]\d{0,12}$/, {
    message: 'amount must be a positive whole VND amount as a string.',
  })
  amount!: string;
}
