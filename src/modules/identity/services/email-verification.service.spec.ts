import { BadRequestException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { EmailVerificationService } from './email-verification.service';
import { RedisService } from '../../../common/services/redis.service';

describe('EmailVerificationService.validateVerificationToken', () => {
  const secret = 'test-secret';
  const jwt = new JwtService({});
  const config = {
    get: (key: string) => (key === 'JWT_SECRET' ? secret : undefined),
  } as unknown as ConfigService;
  const service = new EmailVerificationService({} as RedisService, jwt, config);

  const sign = (payload: object, opts: object = {}) =>
    jwt.sign(payload, { secret, expiresIn: '1h', ...opts });

  const expectInvalid = (fn: () => void) => {
    let caught: unknown;
    try {
      fn();
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(BadRequestException);
    expect((caught as BadRequestException).getResponse()).toMatchObject({
      errorCode: 'EMAIL_VERIFICATION_INVALID',
    });
  };

  it('accepts a valid token for the same email (normalized)', () => {
    const token = sign({ email: 'a@b.com', type: 'email_verification' });
    expect(() =>
      service.validateVerificationToken(token, '  A@B.com '),
    ).not.toThrow();
  });

  it('rejects garbage token', () => {
    expectInvalid(() => service.validateVerificationToken('nope', 'a@b.com'));
  });

  it('rejects token signed with another secret', () => {
    const token = sign(
      { email: 'a@b.com', type: 'email_verification' },
      { secret: 'other' },
    );
    expectInvalid(() => service.validateVerificationToken(token, 'a@b.com'));
  });

  it('rejects expired token', () => {
    const token = sign(
      { email: 'a@b.com', type: 'email_verification' },
      { expiresIn: '-10s' },
    );
    expectInvalid(() => service.validateVerificationToken(token, 'a@b.com'));
  });

  it('rejects wrong token type', () => {
    const token = sign({ email: 'a@b.com', type: 'access' });
    expectInvalid(() => service.validateVerificationToken(token, 'a@b.com'));
  });

  it('rejects token for a different email', () => {
    const token = sign({ email: 'a@b.com', type: 'email_verification' });
    expectInvalid(() => service.validateVerificationToken(token, 'x@y.com'));
  });
});
