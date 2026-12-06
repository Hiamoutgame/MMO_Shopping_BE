import { IsEmail, IsString, Length, Matches } from 'class-validator';

export class SendEmailOtpDto {
  @IsEmail({}, { message: 'INVALID_EMAIL_FORMAT' })
  email: string;
}

export class VerifyEmailOtpDto {
  @IsEmail({}, { message: 'INVALID_EMAIL_FORMAT' })
  email: string;

  @IsString()
  @Length(6, 6, { message: 'OTP_CODE_MUST_BE_6_DIGITS' })
  @Matches(/^\d{6}$/, { message: 'OTP_CODE_MUST_BE_NUMERIC' })
  otpCode: string;
}

export class VerifyEmailOtpResponseDto {
  verificationToken: string;
  expiresIn: string;
}
