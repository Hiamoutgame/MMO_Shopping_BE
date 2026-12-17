import {
  BadRequestException,
  PayloadTooLargeException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { rm } from 'fs/promises';
import * as path from 'path';
import {
  detectImageFormat,
  getLocalUploadsRoot,
  ImageStorageService,
  MAX_IMAGE_SIZE_BYTES,
} from './image-storage.service';

const PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);
const JPEG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);
const WEBP_BUFFER = Buffer.from('RIFF\x24\x00\x00\x00WEBP', 'binary');

describe('ImageStorageService', () => {
  const makeService = (env: Record<string, string | undefined> = {}) => {
    const configService = {
      get: jest.fn((key: string) => env[key]),
    } as unknown as ConfigService;
    return new ImageStorageService(configService);
  };

  it('detects valid JPEG, PNG and WebP magic bytes and rejects spoofed files', () => {
    expect(detectImageFormat(JPEG_BUFFER)).toEqual({
      ext: 'jpg',
      mime: 'image/jpeg',
    });
    expect(detectImageFormat(PNG_BUFFER)).toEqual({
      ext: 'png',
      mime: 'image/png',
    });
    expect(detectImageFormat(WEBP_BUFFER)).toEqual({
      ext: 'webp',
      mime: 'image/webp',
    });
    expect(detectImageFormat(Buffer.from('not-an-image-at-all'))).toBeNull();
  });

  it('rejects missing, oversized (>5MB), or invalid-type image files', () => {
    const service = makeService();

    expect(() => service.validateImage(undefined)).toThrow(BadRequestException);
    expect(() =>
      service.validateImage({
        originalname: 'big.png',
        mimetype: 'image/png',
        size: MAX_IMAGE_SIZE_BYTES + 1,
        buffer: PNG_BUFFER,
      }),
    ).toThrow(PayloadTooLargeException);
    expect(() =>
      service.validateImage({
        originalname: 'evil.png',
        mimetype: 'image/png',
        size: 16,
        buffer: Buffer.from('<svg>not-png</svg>'),
      }),
    ).toThrow(UnsupportedMediaTypeException);
  });

  it('saves locally when Cloudinary is not configured and returns /api/uploads URL', async () => {
    const service = makeService();
    const url = await service.uploadImage(
      {
        originalname: 'test.png',
        mimetype: 'image/png',
        size: PNG_BUFFER.length,
        buffer: PNG_BUFFER,
      },
      'test-folder',
    );

    expect(url).toMatch(/^\/api\/uploads\/test-folder\/[0-9a-f-]+\.png$/);
    const savedPath = path.join(
      getLocalUploadsRoot(),
      'test-folder',
      path.basename(url),
    );
    await rm(path.dirname(savedPath), { recursive: true, force: true });
  });

  it('validates all files before uploading batch', async () => {
    const service = makeService();
    await expect(
      service.uploadImages(
        [
          {
            originalname: 'ok.webp',
            size: WEBP_BUFFER.length,
            buffer: WEBP_BUFFER,
          },
          {
            originalname: 'bad.txt',
            size: 16,
            buffer: Buffer.from('plain text file!'),
          },
        ],
        'test-batch',
      ),
    ).rejects.toThrow(UnsupportedMediaTypeException);
  });
});
