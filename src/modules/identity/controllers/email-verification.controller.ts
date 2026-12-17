import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Ip,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SWAGGER_TAGS } from '../../../common/swagger/swagger-tags';
import { EmailVerificationService } from '../services/email-verification.service';
import {
  SendEmailOtpDto,
  VerifyEmailOtpDto,
  VerifyEmailOtpResponseDto,
} from '../dto/email-verification.dto';

@ApiTags(SWAGGER_TAGS.AUTH)
@Controller('v1')
export class EmailVerificationController {
  constructor(
    private readonly emailVerificationService: EmailVerificationService,
  ) {}

  @Post('send-email-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Gửi mã OTP xác thực email' })
  @ApiResponse({ status: 200, description: 'OTP sent successfully' })
  async sendOTP(@Body() dto: SendEmailOtpDto): Promise<{ message: string }> {
    await this.emailVerificationService.sendOTP(dto.email);

    return {
      message: 'OTP_SENT_SUCCESSFULLY',
    };
  }

  @Post('verify-email-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Xác thực mã OTP email để nhận verificationToken' })
  @ApiResponse({ status: 200, type: VerifyEmailOtpResponseDto })
  async verifyOTP(
    @Body() dto: VerifyEmailOtpDto,
    @Ip() ipAddress: string,
  ): Promise<VerifyEmailOtpResponseDto> {
    const verificationToken = await this.emailVerificationService.verifyOTP(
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
