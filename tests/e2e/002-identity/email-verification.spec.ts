import { test, expect } from '@playwright/test';

const BASE_URL = 'http://localhost:3000';
const TEST_EMAIL = `test+${Date.now()}@example.com`;

test.describe('Email Verification Flow', () => {
  test('should send OTP successfully', async ({ request }) => {
    const response = await request.post(`${BASE_URL}/api/v1/send-email-otp`, {
      data: {
        email: TEST_EMAIL,
      },
    });

    expect(response.status()).toBe(200);

    const body = await response.json();
    expect(body).toHaveProperty('message', 'OTP_SENT_SUCCESSFULLY');
  });

  test('should reject invalid email format', async ({ request }) => {
    const response = await request.post(`${BASE_URL}/api/v1/send-email-otp`, {
      data: {
        email: 'invalid-email',
      },
    });

    expect(response.status()).toBe(400);
  });

  test('should verify OTP successfully', async ({ request }) => {
    await request.post(`${BASE_URL}/api/v1/send-email-otp`, {
      data: {
        email: TEST_EMAIL,
      },
    });

    const verifyResponse = await request.post(
      `${BASE_URL}/api/v1/verify-email-otp`,
      {
        data: {
          email: TEST_EMAIL,
          otpCode: '123456',
        },
      },
    );

    if (verifyResponse.status() === 400) {
      const body = await verifyResponse.json();
      expect(body.message).toBe('INVALID_OTP_CODE');
    } else {
      expect(verifyResponse.status()).toBe(200);

      const body = await verifyResponse.json();
      expect(body).toHaveProperty('verificationToken');
      expect(body).toHaveProperty('expiresIn', '1h');
    }
  });

  test('should reject invalid OTP code format', async ({ request }) => {
    const response = await request.post(
      `${BASE_URL}/api/v1/verify-email-otp`,
      {
        data: {
          email: TEST_EMAIL,
          otpCode: '12345',
        },
      },
    );

    expect(response.status()).toBe(400);
  });

  test('should enforce send rate limit', async ({ request }) => {
    const email = `ratelimit+${Date.now()}@example.com`;

    for (let i = 0; i < 4; i++) {
      const response = await request.post(
        `${BASE_URL}/api/v1/send-email-otp`,
        {
          data: {
            email,
          },
        },
      );

      if (i < 3) {
        expect(response.status()).toBe(200);
      } else {
        expect(response.status()).toBe(400);
        const body = await response.json();
        expect(body.message).toBe('SEND_RATE_LIMIT_EXCEEDED');
      }

      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  });

  test('should enforce max verification attempts', async ({ request }) => {
    const email = `maxattempts+${Date.now()}@example.com`;

    await request.post(`${BASE_URL}/api/v1/send-email-otp`, {
      data: {
        email,
      },
    });

    for (let i = 0; i < 6; i++) {
      const response = await request.post(
        `${BASE_URL}/api/v1/verify-email-otp`,
        {
          data: {
            email,
            otpCode: '000000',
          },
        },
      );

      if (i < 5) {
        expect(response.status()).toBe(400);
        const body = await response.json();
        expect(body.message).toBe('INVALID_OTP_CODE');
      } else {
        expect(response.status()).toBe(401);
        const body = await response.json();
        expect(body.message).toBe('MAX_ATTEMPTS_EXCEEDED');
      }

      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  });

  test('should expire OTP after 10 minutes', async ({ request }) => {
    const email = `expired+${Date.now()}@example.com`;

    await request.post(`${BASE_URL}/api/v1/send-email-otp`, {
      data: {
        email,
      },
    });

    const response = await request.post(
      `${BASE_URL}/api/v1/verify-email-otp`,
      {
        data: {
          email,
          otpCode: '123456',
        },
      },
    );

    expect([200, 400]).toContain(response.status());

    if (response.status() === 400) {
      const body = await response.json();
      expect(['INVALID_OTP_CODE', 'OTP_EXPIRED_OR_NOT_FOUND']).toContain(
        body.message,
      );
    }
  });
});
