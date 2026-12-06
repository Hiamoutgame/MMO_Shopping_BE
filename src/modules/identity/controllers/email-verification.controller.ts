import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Ip,
} from '@nestjs/common';
import { EmailVerificationService } from '../services/email-verification.service';
import {
  SendEmailOtpDto,
  VerifyEmailOtpDto,
  VerifyEmailOtpResponseDto,
} from '../dto/email-verification.dto';

@Controller('api/v1')
export class EmailVerificationController {
  constructor(
    private readonly emailVerificationService: EmailVerificationService,
  ) {}

  @Post('send-email-otp')
  @HttpCode(HttpStatus.OK)
  async sendOTP(@Body() dto: SendEmailOtpDto): Promise<{ message: string }> {
    await this.emailVerificationService.sendOTP(dto.email);

    return {
      message: 'OTP_SENT_SUCCESSFULLY',
    };
  }

  @Post('verify-email-otp')
  @HttpCode(HttpStatus.OK)
  async verifyOTP(
    @Body() dto: VerifyEmailOtpDto,
    @Ip() ipAddress: string,
  ): Promise<VerifyEmailOtpResponseDto> {
    const verificationToken =
      await this.emailVerificationService.verifyOTP(
        dto.email,
        dto.otpCode,
        ipAddress,
      );

    return {
      verificationToken,
      expiresIn: '1h',
    };
  }
}
