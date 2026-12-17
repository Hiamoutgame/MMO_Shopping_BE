import Redis from 'ioredis';

/**
 * The OTP verify limit is per IP (`otp:verify:<ip>`, 10 per 10 minutes) and
 * every test calls from 127.0.0.1, so the counter must be reset between cases.
 * Only keys of that prefix are touched.
 */
export async function clearOtpVerifyCounters(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to touch Redis in production.');
  }
  const client = new Redis({
    host: process.env.REDIS_HOST ?? '127.0.0.1',
    port: Number(process.env.REDIS_PORT ?? 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    db: Number(process.env.REDIS_DB ?? 0),
    lazyConnect: true,
  });
  try {
    await client.connect();
    const keys = await client.keys('otp:verify:*');
    if (keys.length) await client.del(...keys);
  } finally {
    client.disconnect();
  }
}
