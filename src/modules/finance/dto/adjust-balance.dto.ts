import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString, Length, Matches } from 'class-validator';

export class AdjustBalanceDto {
  @ApiProperty({ enum: ['CREDIT', 'DEBIT'] })
  @IsIn(['CREDIT', 'DEBIT'])
  direction!: 'CREDIT' | 'DEBIT';

  @ApiProperty({ example: '50000' })
  @IsString()
  @Matches(/^(?:0\.\d{0,3}[1-9]|0\.\d{1,2}[1-9]\d|[1-9]\d*(?:\.\d{1,4})?)$/, {
    message: 'amount must be a positive decimal with up to 4 decimal places.',
  })
  amount!: string;

  @ApiProperty({ minLength: 5, maxLength: 500 })
  @IsString()
  @Length(5, 500)
  reason!: string;
}
