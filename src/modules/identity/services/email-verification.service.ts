import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { RedisService } from '../../../common/services/redis.service';
import * as crypto from 'crypto';

interface OtpData {
  code: string;
  attempts: number;
  createdAt: number;
}

@Injectable()
export class EmailVerificationService {
  private readonly logger = new Logger(EmailVerificationService.name);
  private readonly OTP_TTL = 10 * 60;
  private readonly MAX_ATTEMPTS = 5;
  private readonly MAX_SEND_PER_HOUR = 3;
  private readonly MAX_VERIFY_PER_10MIN_PER_IP = 10;

  constructor(
    private readonly redisService: RedisService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async sendOTP(email: string): Promise<void> {
    const normalizedEmail = email.toLowerCase().trim();

    await this.checkSendRateLimit(normalizedEmail);

    const otpCode = this.generateOTP();

    const otpData: OtpData = {
      code: otpCode,
      attempts: 0,
      createdAt: Date.now(),
    };

    const key = this.getOtpKey(normalizedEmail);
    await this.redisService.set(key, JSON.stringify(otpData), this.OTP_TTL);

    await this.incrementSendCounter(normalizedEmail);

    this.logger.log(`OTP sent to ${normalizedEmail}`);
  }

  async verifyOTP(
    email: string,
    otpCode: string,
    ipAddress: string,
  ): Promise<string> {
    const normalizedEmail = email.toLowerCase().trim();

    await this.checkVerifyRateLimit(ipAddress);

    const key = this.getOtpKey(normalizedEmail);
    const rawData = await this.redisService.get(key);

    if (!rawData) {
      throw new BadRequestException('OTP_EXPIRED_OR_NOT_FOUND');
    }

    const otpData = JSON.parse(rawData) as OtpData;

    if (otpData.attempts >= this.MAX_ATTEMPTS) {
      await this.redisService.del(key);
      throw new UnauthorizedException('MAX_ATTEMPTS_EXCEEDED');
    }

    const isValid = this.constantTimeCompare(otpData.code, otpCode);

    if (!isValid) {
      otpData.attempts += 1;
      await this.redisService.set(key, JSON.stringify(otpData), this.OTP_TTL);
      await this.incrementVerifyCounter(ipAddress);

      throw new BadRequestException('INVALID_OTP_CODE');
    }

    await this.redisService.del(key);

    const verificationToken = this.generateVerificationToken(normalizedEmail);

    this.logger.log(`Email verified successfully: ${normalizedEmail}`);

    return verificationToken;
  }

  validateVerificationToken(token: string, email: string): void {
    const invalid = () =>
      new BadRequestException({
        success: false,
        data: null,
        message: 'Email verification token is invalid or expired.',
        errorCode: 'EMAIL_VERIFICATION_INVALID',
      });

    let payload: { email?: unknown; type?: unknown };
    try {
      payload = this.jwtService.verify<{ email?: unknown; type?: unknown }>(
        token,
        {
          secret: this.configService.get<string>('JWT_SECRET'),
        },
      );
    } catch {
      throw invalid();
    }

    const normalizedEmail = (email ?? '').toLowerCase().trim();
    if (
      payload?.type !== 'email_verification' ||
      typeof payload.email !== 'string' ||
      payload.email.toLowerCase().trim() !== normalizedEmail
    ) {
      throw invalid();
    }
  }

  private generateOTP(): string {
    return crypto.randomInt(100000, 999999).toString();
  }

  private generateVerificationToken(email: string): string {
    const payload = {
      email,
      type: 'email_verification',
      iat: Math.floor(Date.now() / 1000),
    };

    return this.jwtService.sign(payload, {
      expiresIn: '1h',
      secret: this.configService.get<string>('JWT_SECRET'),
    });
  }

  private constantTimeCompare(a: string, b: string): boolean {
    if (a.length !== b.length) {
      return false;
    }

    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');

    return crypto.timingSafeEqual(bufA, bufB);
  }

  private async checkSendRateLimit(email: string): Promise<void> {
    const counterKey = this.getSendCounterKey(email);
    const count = await this.redisService.get(counterKey);

    if (count && parseInt(count) >= this.MAX_SEND_PER_HOUR) {
      throw new BadRequestException('SEND_RATE_LIMIT_EXCEEDED');
    }
  }

  private async incrementSendCounter(email: string): Promise<void> {
    const counterKey = this.getSendCounterKey(email);
    const currentCount = await this.redisService.incr(counterKey);

    if (currentCount === 1) {
      await this.redisService.expire(counterKey, 3600);
    }
  }

  private async checkVerifyRateLimit(ipAddress: string): Promise<void> {
    const counterKey = this.getVerifyCounterKey(ipAddress);
    const count = await this.redisService.get(counterKey);

    if (count && parseInt(count) >= this.MAX_VERIFY_PER_10MIN_PER_IP) {
      throw new BadRequestException('VERIFY_RATE_LIMIT_EXCEEDED');
    }
  }

  private async incrementVerifyCounter(ipAddress: string): Promise<void> {
    const counterKey = this.getVerifyCounterKey(ipAddress);
    const currentCount = await this.redisService.incr(counterKey);

    if (currentCount === 1) {
      await this.redisService.expire(counterKey, 600);
    }
  }

  private getOtpKey(email: string): string {
    return `otp:${email}`;
  }

  private getSendCounterKey(email: string): string {
    return `otp:send:${email}`;
  }

  private getVerifyCounterKey(ipAddress: string): string {
    return `otp:verify:${ipAddress}`;
  }
}
