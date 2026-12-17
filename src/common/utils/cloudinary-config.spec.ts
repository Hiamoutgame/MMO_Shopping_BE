import { resolveCloudinaryCredentials } from './cloudinary-config';

describe('resolveCloudinaryCredentials', () => {
  it('reads key, secret and cloud name from CLOUDINARY_URL', () => {
    expect(
      resolveCloudinaryCredentials({
        CLOUDINARY_URL: 'cloudinary://123456:abc%2Fdef@my-cloud',
      }),
    ).toEqual({
      cloudName: 'my-cloud',
      apiKey: '123456',
      apiSecret: 'abc/def',
    });
  });

  it('lets separate variables override parts of the URL', () => {
    expect(
      resolveCloudinaryCredentials({
        CLOUDINARY_URL: 'cloudinary://url-key:url-secret@url-cloud',
        CLOUDINARY_API_SECRET: 'env-secret',
      }),
    ).toEqual({
      cloudName: 'url-cloud',
      apiKey: 'url-key',
      apiSecret: 'env-secret',
    });
  });

  it('returns null when a part is missing', () => {
    expect(
      resolveCloudinaryCredentials({
        CLOUDINARY_URL: 'cloudinary://key@cloud',
      }),
    ).toBeNull();
    expect(resolveCloudinaryCredentials({})).toBeNull();
  });

  it('throws on a URL with another scheme', () => {
    expect(() =>
      resolveCloudinaryCredentials({ CLOUDINARY_URL: 'https://k:s@cloud' }),
    ).toThrow(/cloudinary:\/\//);
  });
});
