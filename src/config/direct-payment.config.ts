import { registerAs } from '@nestjs/config';

function toPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = parseInt(value ?? '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export interface DirectPaymentConfig {
  enabled: boolean;
  timeoutMinutes: number;
}

export default registerAs('directPayment', (): DirectPaymentConfig => ({
  enabled:
    (process.env.DIRECT_PAYMENT_ENABLED ?? 'true').trim().toLowerCase() !==
    'false',
  timeoutMinutes: toPositiveInt(process.env.DIRECT_PAYMENT_TIMEOUT_MINUTES, 15),
}));
