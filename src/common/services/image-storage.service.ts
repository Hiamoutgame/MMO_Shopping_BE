import {
  BadRequestException,
  Injectable,
  PayloadTooLargeException,
  ServiceUnavailableException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import * as path from 'path';
import { resolveCloudinaryCredentials } from '../utils/cloudinary-config';

export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
export const MAX_INVENTORY_IMAGE_FILES = 10;

export interface UploadedImageFile {
  fieldname?: string;
  originalname: string;
  mimetype?: string;
  size: number;
  buffer: Buffer;
}

interface DetectedImageFormat {
  ext: 'jpg' | 'png' | 'webp';
  mime: 'image/jpeg' | 'image/png' | 'image/webp';
}

export function detectImageFormat(buffer: Buffer): DetectedImageFormat | null {
  if (!buffer || buffer.length < 12) {
    return null;
  }
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

export function getLocalUploadsRoot(): string {
  return path.resolve(process.cwd(), 'uploads');
}

/**
 * Xác thực và lưu trữ ảnh cho sản phẩm / tài khoản TikTok.
 * Dùng Cloudinary khi có `CLOUDINARY_URL` hoặc đủ `CLOUDINARY_*`; ngược lại lưu đĩa cục bộ
 * dưới `/uploads` và phục vụ tĩnh qua `/api/uploads/*`.
 */
@Injectable()
export class ImageStorageService {
  constructor(private readonly configService: ConfigService) {}

  validateImage(file: UploadedImageFile | undefined): DetectedImageFormat {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Vui lòng chọn tệp ảnh hợp lệ.',
        errorCode: 'VALIDATION_ERROR',
      });
    }
    const size = Math.max(file.size ?? 0, file.buffer.length);
    if (size > MAX_IMAGE_SIZE_BYTES) {
      throw new PayloadTooLargeException({
        success: false,
        data: null,
        message: 'Ảnh vượt quá dung lượng tối đa 5 MB.',
        errorCode: 'FILE_TOO_LARGE',
      });
    }
    const detected = detectImageFormat(file.buffer);
    if (!detected) {
      throw new UnsupportedMediaTypeException({
        success: false,
        data: null,
        message: 'Chỉ nhận ảnh JPG, PNG hoặc WebP.',
        errorCode: 'INVALID_IMAGE_TYPE',
      });
    }
    return detected;
  }

  async uploadImage(
    file: UploadedImageFile | undefined,
    subFolder: string,
  ): Promise<string> {
    const format = this.validateImage(file);
    const safeSubFolder = subFolder.replace(/[^a-zA-Z0-9/_-]/g, '');
    const buffer = (file as UploadedImageFile).buffer;

    const cloudinary = resolveCloudinaryCredentials({
      CLOUDINARY_URL: this.configService.get<string>('CLOUDINARY_URL'),
      CLOUDINARY_CLOUD_NAME: this.configService.get<string>(
        'CLOUDINARY_CLOUD_NAME',
      ),
      CLOUDINARY_API_KEY: this.configService.get<string>('CLOUDINARY_API_KEY'),
      CLOUDINARY_API_SECRET: this.configService.get<string>(
        'CLOUDINARY_API_SECRET',
      ),
    });

    if (cloudinary) {
      return this.uploadToCloudinary(
        buffer,
        format,
        safeSubFolder,
        cloudinary.cloudName,
        cloudinary.apiKey,
        cloudinary.apiSecret,
      );
    }

    return this.saveLocally(buffer, format.ext, safeSubFolder);
  }

  async uploadImages(
    files: UploadedImageFile[],
    subFolder: string,
  ): Promise<string[]> {
    if (!files.length) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Vui lòng tải lên ít nhất 1 ảnh.',
        errorCode: 'VALIDATION_ERROR',
      });
    }
    if (files.length > MAX_INVENTORY_IMAGE_FILES) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: `Chỉ được tải tối đa ${MAX_INVENTORY_IMAGE_FILES} ảnh mỗi lần.`,
        errorCode: 'VALIDATION_ERROR',
      });
    }

    // Validate toàn bộ trước khi ghi bất kỳ tệp nào lên storage.
    for (const file of files) {
      this.validateImage(file);
    }

    const urls: string[] = [];
    for (const file of files) {
      urls.push(await this.uploadImage(file, subFolder));
    }
    return urls;
  }

  private async saveLocally(
    buffer: Buffer,
    ext: string,
    subFolder: string,
  ): Promise<string> {
    const relativeSegments = subFolder
      .split('/')
      .filter((segment) => segment.length > 0 && segment !== '..');
    const targetDir = path.join(getLocalUploadsRoot(), ...relativeSegments);
    await mkdir(targetDir, { recursive: true });
    const fileName = `${randomUUID()}.${ext}`;
    await writeFile(path.join(targetDir, fileName), buffer);

    const relativeUrl = `/api/uploads/${[...relativeSegments, fileName].join('/')}`;
    const publicBaseUrl = this.configService
      .get<string>('PUBLIC_BASE_URL')
      ?.replace(/\/+$/, '');
    return publicBaseUrl ? `${publicBaseUrl}${relativeUrl}` : relativeUrl;
  }

  private async uploadToCloudinary(
    buffer: Buffer,
    format: DetectedImageFormat,
    subFolder: string,
    cloudName: string,
    apiKey: string,
    apiSecret: string,
  ): Promise<string> {
    const rootFolder = (
      this.configService.get<string>('CLOUDINARY_FOLDER') || 'mmo-shopping'
    ).replace(/^\/+|\/+$/g, '');
    const folder = [rootFolder, subFolder].filter(Boolean).join('/');
    const publicId = randomUUID();
    const timestamp = Math.floor(Date.now() / 1000);

    const signBase = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash('sha1').update(signBase).digest('hex');

    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(buffer)], { type: format.mime }),
      `${publicId}.${format.ext}`,
    );
    form.append('api_key', apiKey);
    form.append('timestamp', String(timestamp));
    form.append('folder', folder);
    form.append('public_id', publicId);
    form.append('signature', signature);

    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`,
      { method: 'POST', body: form },
    );
    if (!response.ok) {
      throw new ServiceUnavailableException({
        success: false,
        data: null,
        message: 'Không thể tải ảnh lên dịch vụ lưu trữ.',
        errorCode: 'IMAGE_STORAGE_UNAVAILABLE',
      });
    }
    const body = (await response.json()) as { secure_url?: string };
    if (!body.secure_url) {
      throw new ServiceUnavailableException({
        success: false,
        data: null,
        message: 'Dịch vụ lưu trữ không trả về đường dẫn ảnh.',
        errorCode: 'IMAGE_STORAGE_UNAVAILABLE',
      });
    }
    return body.secure_url;
  }
}
