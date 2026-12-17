import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Length, Matches } from 'class-validator';

export class SendEmailOtpDto {
  @ApiProperty({
    example: 'user@example.com',
    description: 'Email to receive 6-digit OTP',
  })
  @IsEmail({}, { message: 'INVALID_EMAIL_FORMAT' })
  email: string;
}

export class VerifyEmailOtpDto {
  @ApiProperty({
    example: 'user@example.com',
    description: 'Email being verified',
  })
  @IsEmail({}, { message: 'INVALID_EMAIL_FORMAT' })
  email: string;

  @ApiProperty({ example: '123456', description: '6-digit numeric OTP code' })
  @IsString()
  @Length(6, 6, { message: 'OTP_CODE_MUST_BE_6_DIGITS' })
  @Matches(/^\d{6}$/, { message: 'OTP_CODE_MUST_BE_NUMERIC' })
  otpCode: string;
}

export class VerifyEmailOtpResponseDto {
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
  verificationToken: string;

  @ApiProperty({ example: '1h' })
  expiresIn: string;
}
