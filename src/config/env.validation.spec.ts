import 'reflect-metadata';
import { validate } from './env.validation';

const baseEnv = {
  NODE_ENV: 'production',
  PORT: '3000',
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  SWAGGER_ENABLED: 'false',
  SWAGGER_PATH: 'api/docs',
  SWAGGER_TITLE: 't',
  SWAGGER_DESCRIPTION: 'd',
  SWAGGER_VERSION: '1',
  JWT_SECRET: 's',
  JWT_EXPIRES_IN: '15m',
  REFRESH_TOKEN_EXPIRES_DAYS: '7',
  INVENTORY_ENCRYPTION_KEY: 'k',
  PAYMENT_CALLBACK_SECRET: 'c',
  HOANPHI_API_BASE_URL: 'http://example.test',
  HOANPHI_TIMEOUT_MS: '1000',
  INTEGRATION_ENCRYPTION_KEY: 'i',
};

const cloudinary = {
  CLOUDINARY_CLOUD_NAME: 'cloud',
  CLOUDINARY_API_KEY: 'key',
  CLOUDINARY_API_SECRET: 'secret',
};

describe('env validation: Cloudinary', () => {
  it('rejects production without Cloudinary credentials', () => {
    expect(() => validate(baseEnv)).toThrow(/Cloudinary is required/);
  });

  it('rejects production with an empty Cloudinary secret', () => {
    expect(() =>
      validate({ ...baseEnv, ...cloudinary, CLOUDINARY_API_SECRET: '' }),
    ).toThrow(/Cloudinary is required/);
  });

  it('accepts production with only CLOUDINARY_URL', () => {
    expect(() =>
      validate({
        ...baseEnv,
        CLOUDINARY_URL: 'cloudinary://key:secret@demo-cloud',
      }),
    ).not.toThrow();
  });

  it('accepts CLOUDINARY_URL for the cloud name plus separate key and secret', () => {
    expect(() =>
      validate({
        ...baseEnv,
        CLOUDINARY_URL: 'cloudinary://demo-cloud',
        CLOUDINARY_API_KEY: 'key',
        CLOUDINARY_API_SECRET: 'secret',
      }),
    ).not.toThrow();
  });

  it('rejects a CLOUDINARY_URL that is not cloudinary://', () => {
    expect(() =>
      validate({ ...baseEnv, CLOUDINARY_URL: 'https://key:secret@demo' }),
    ).toThrow(/cloudinary:\/\//);
  });

  it('accepts production with Cloudinary credentials', () => {
    expect(() => validate({ ...baseEnv, ...cloudinary })).not.toThrow();
  });

  it('allows development without Cloudinary (local disk fallback)', () => {
    expect(() =>
      validate({ ...baseEnv, NODE_ENV: 'development' }),
    ).not.toThrow();
  });
});
