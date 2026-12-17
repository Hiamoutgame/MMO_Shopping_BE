import { BadRequestException } from '@nestjs/common';
import { formatMoney } from '../../../common/utils/money';
import { COST_PRICE_REGEX } from '../dto/create-inventory-item.dto';
import {
  ImportColumnGroup,
  ImportColumnMappingDto,
} from '../dto/inventory-import.dto';

/** DB check constraint ép followerCount/videoCount về int4. */
const MAX_INT4 = 2147483647;
const DEFAULT_NICHE = 'TikTok';
const MAX_NICHE_LENGTH = 100;
const MAX_EXTRA_METADATA_LENGTH = 200;
const PAYLOAD_KEY_REGEX = /^[A-Za-z0-9][A-Za-z0-9_\- ]{0,99}$/;
const PUBLIC_KEY_REGEX = /^[A-Za-z][A-Za-z0-9_]{0,49}$/;

/**
 * Khóa nhạy cảm (đã chuẩn hóa: lowercase, bỏ khoảng trắng/gạch dưới/gạch nối)
 * không được phép nằm trong publicMetadata (BIZ-09, BIZ-TIKTOK-02).
 */
const SENSITIVE_KEYS = new Set([
  'password',
  'pass',
  'passwd',
  'pwd',
  'emailpassword',
  'mailpass',
  'cookie',
  'cookies',
  '2fa',
  'twofa',
  'twofactor',
  'totp',
  'otp',
  'secret',
  'token',
  'accesstoken',
  'refreshtoken',
  'apikey',
  'privatekey',
  'recoverycode',
  'session',
  'sessionid',
  'credentials',
  'payload',
  'encryptedpayload',
]);

export function normalizeFieldKey(key: string): string {
  return key
    .toLowerCase()
    .trim()
    .replace(/[\s_-]/g, '');
}

export function isSensitiveFieldKey(key: string): boolean {
  return SENSITIVE_KEYS.has(normalizeFieldKey(key));
}

function validationError(message: string, errorCode = 'VALIDATION_ERROR') {
  return new BadRequestException({
    success: false,
    data: null,
    message,
    errorCode,
  });
}

export function payloadKeyOf(mapping: {
  columnIndex: number;
  fieldKey?: string | null;
}): string {
  return mapping.fieldKey?.trim() || `column_${mapping.columnIndex}`;
}

/** Validate mapping dùng chung cho Preset và Import/Preview. */
export function validateColumnMappings(
  mappings: readonly {
    columnIndex: number;
    group: ImportColumnGroup;
    fieldKey?: string | null;
  }[],
): void {
  const seenIndexes = new Set<number>();
  for (const mapping of mappings) {
    if (seenIndexes.has(mapping.columnIndex)) {
      throw validationError(
        `columnIndex ${mapping.columnIndex} bị trùng trong columnMappings.`,
      );
    }
    seenIndexes.add(mapping.columnIndex);
  }

  const payloadMappings = mappings.filter(
    (m) => m.group === ImportColumnGroup.PAYLOAD,
  );
  if (payloadMappings.length < 1) {
    throw validationError('Phải có ít nhất 1 cột thuộc nhóm payload.');
  }
  if (
    mappings.filter((m) => m.group === ImportColumnGroup.COST_PRICE).length > 1
  ) {
    throw validationError('Chỉ được map tối đa 1 cột costPrice.');
  }
  if (mappings.filter((m) => m.group === ImportColumnGroup.PRICE).length > 1) {
    throw validationError('Chỉ được map tối đa 1 cột price.');
  }

  const payloadKeys = new Set<string>();
  for (const mapping of payloadMappings) {
    const key = payloadKeyOf(mapping);
    if (!PAYLOAD_KEY_REGEX.test(key)) {
      throw validationError(
        `fieldKey của cột payload ${mapping.columnIndex} không hợp lệ.`,
      );
    }
    if (payloadKeys.has(key)) {
      throw validationError(`fieldKey payload "${key}" bị trùng.`);
    }
    payloadKeys.add(key);
  }

  const publicKeys = new Set<string>();
  for (const mapping of mappings) {
    if (mapping.group !== ImportColumnGroup.PUBLIC_METADATA) continue;
    const key = mapping.fieldKey?.trim();
    if (!key) {
      throw validationError(
        `Cột publicMetadata ${mapping.columnIndex} phải có fieldKey.`,
      );
    }
    if (isSensitiveFieldKey(key)) {
      throw validationError(
        'Không được phép đưa trường nhạy cảm vào thông tin công khai (publicMetadata).',
        'SENSITIVE_FIELD_IN_PUBLIC_METADATA',
      );
    }
    if (!PUBLIC_KEY_REGEX.test(key)) {
      throw validationError(
        `fieldKey của cột publicMetadata ${mapping.columnIndex} không hợp lệ.`,
      );
    }
    if (publicKeys.has(key)) {
      throw validationError(`fieldKey publicMetadata "${key}" bị trùng.`);
    }
    publicKeys.add(key);
  }
}

export interface AnalyzedImportRow {
  rowIndex: number;
  columnCount: number;
  valid: boolean;
  errors: string[];
  payload: Record<string, string>;
  publicMetadata: ImportPublicMetadata;
  costPrice: string | null;
  price: string | null;
}

export type ImportPublicMetadata = {
  followerCount: number;
  videoCount: number;
  niche: string;
  [key: string]: string | number;
};

export interface ImportAnalysis {
  expectedColumnCount: number;
  rows: AnalyzedImportRow[];
  validCount: number;
  errorCount: number;
}

export interface AnalyzeImportInput {
  rows: unknown[][];
  columnMappings: readonly ImportColumnMappingDto[];
  expectedColumnCount?: number;
  defaultCostPrice?: string | null;
  defaultPrice?: string | null;
}

function cellToString(cell: unknown): string | null {
  if (cell === null || cell === undefined) return '';
  if (typeof cell === 'string') return cell.trim();
  if (typeof cell === 'number' || typeof cell === 'boolean') {
    return String(cell).trim();
  }
  return null;
}

function parseCount(raw: string): number | null {
  if (!/^\d{1,10}$/.test(raw)) return null;
  const value = Number(raw);
  return value <= MAX_INT4 ? value : null;
}

/**
 * Phân tích từng dòng: lệch số cột, thiếu payload, sai giá vốn/số đếm.
 * Thông báo lỗi KHÔNG chứa giá trị ô để không lộ dữ liệu nhạy cảm.
 */
export function analyzeImportRows(input: AnalyzeImportInput): ImportAnalysis {
  validateColumnMappings(input.columnMappings);

  const rawRows = input.rows;
  const firstLength = Array.isArray(rawRows[0]) ? rawRows[0].length : 0;
  const expectedColumnCount = input.expectedColumnCount ?? firstLength;
  const maxIndex = Math.max(...input.columnMappings.map((m) => m.columnIndex));
  if (maxIndex >= expectedColumnCount) {
    throw validationError(
      `columnIndex ${maxIndex} vượt quá số cột chuẩn (${expectedColumnCount}).`,
    );
  }

  const defaultCost =
    input.defaultCostPrice === undefined || input.defaultCostPrice === null
      ? null
      : formatMoney(input.defaultCostPrice);

  const defaultPrice =
    input.defaultPrice === undefined || input.defaultPrice === null
      ? null
      : formatMoney(input.defaultPrice);

  const rows: AnalyzedImportRow[] = rawRows.map((rawRow, rowIndex) => {
    const result: AnalyzedImportRow = {
      rowIndex,
      columnCount: Array.isArray(rawRow) ? rawRow.length : 0,
      valid: true,
      errors: [],
      payload: {},
      publicMetadata: {
        followerCount: 0,
        videoCount: 0,
        niche: DEFAULT_NICHE,
      },
      costPrice: defaultCost,
      price: defaultPrice,
    };
    const fail = (message: string) => {
      result.errors.push(message);
      result.valid = false;
    };

    if (!Array.isArray(rawRow)) {
      fail('Dòng dữ liệu không hợp lệ.');
      return result;
    }
    if (rawRow.length !== expectedColumnCount) {
      fail(
        `Số cột thực tế (${rawRow.length}) lệch so với số cột chuẩn (${expectedColumnCount}).`,
      );
      return result;
    }

    const cells = rawRow.map(cellToString);
    if (cells.some((cell) => cell === null)) {
      fail('Có ô dữ liệu không phải chuỗi hoặc số.');
      return result;
    }

    for (const mapping of input.columnMappings) {
      const value = cells[mapping.columnIndex] as string;
      switch (mapping.group) {
        case ImportColumnGroup.PAYLOAD:
          result.payload[payloadKeyOf(mapping)] = value;
          break;
        case ImportColumnGroup.COST_PRICE:
          if (value === '') break;
          if (!COST_PRICE_REGEX.test(value)) {
            fail(`Giá vốn ở cột ${mapping.columnIndex} không hợp lệ.`);
          } else {
            result.costPrice = formatMoney(value);
          }
          break;
        case ImportColumnGroup.PRICE:
          if (value === '') break;
          if (!COST_PRICE_REGEX.test(value)) {
            fail(`Giá bán ở cột ${mapping.columnIndex} không hợp lệ.`);
          } else {
            result.price = formatMoney(value);
          }
          break;
        case ImportColumnGroup.PUBLIC_METADATA: {
          const key = (mapping.fieldKey as string).trim();
          if (value === '') break;
          if (key === 'followerCount' || key === 'videoCount') {
            const count = parseCount(value);
            if (count === null) {
              fail(
                `${key} ở cột ${mapping.columnIndex} phải là số nguyên >= 0.`,
              );
            } else {
              result.publicMetadata[key] = count;
            }
          } else if (key === 'niche') {
            if (value.length > MAX_NICHE_LENGTH) {
              fail(`niche ở cột ${mapping.columnIndex} quá dài.`);
            } else {
              result.publicMetadata.niche = value;
            }
          } else if (value.length > MAX_EXTRA_METADATA_LENGTH) {
            fail(`${key} ở cột ${mapping.columnIndex} quá dài.`);
          } else {
            result.publicMetadata[key] = value;
          }
          break;
        }
        default:
          break;
      }
    }

    if (!Object.values(result.payload).some((value) => value !== '')) {
      fail('Thiếu toàn bộ giá trị payload.');
    }
    if (result.valid && result.price === null) {
      fail('Thiếu giá bán và không có defaultPrice.');
    }
    return result;
  });

  const errorCount = rows.filter((row) => !row.valid).length;
  return {
    expectedColumnCount,
    rows,
    validCount: rows.length - errorCount,
    errorCount,
  };
}

/** Che giá trị payload cho bản xem trước: khóa nhạy cảm che toàn bộ. */
export function maskPayload(
  payload: Record<string, string>,
): Record<string, string> {
  return Object.fromEntries(
    Object.entries(payload).map(([key, value]) => {
      if (value === '') return [key, ''];
      if (isSensitiveFieldKey(key) || value.length <= 3) {
        return [key, '***'];
      }
      return [key, `${value.slice(0, 3)}***`];
    }),
  );
}
