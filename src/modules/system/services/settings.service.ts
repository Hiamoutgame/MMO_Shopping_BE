import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { redactSecrets } from '../../../common/utils/redact';
import { SystemSetting } from '../entities/system-setting.entity';

interface CacheEntry {
  rawValue: Record<string, unknown>;
  isPublic: boolean;
  expiresAt: number;
}

const DEFAULT_CACHE_TTL_MS = 30_000;

@Injectable()
export class SettingsService {
  private readonly cache = new Map<string, CacheEntry>();

  constructor(
    @InjectRepository(SystemSetting)
    private readonly settingRepository: Repository<SystemSetting>,
    private readonly cryptoService: CryptoService,
  ) {}

  async getGroup(
    group: string,
    secretFields: string[] = [],
  ): Promise<Record<string, unknown>> {
    const entry = await this.loadRawGroup(group);
    return this.toSafeOutput(entry.rawValue, secretFields);
  }

  async getDecryptedSecret(
    group: string,
    field: string,
  ): Promise<string | null> {
    const entry = await this.loadRawGroup(group);
    const encryptedMap = entry.rawValue.__encryptedSecrets as
      Record<string, string> | undefined;
    const cipher = encryptedMap?.[field];
    if (!cipher) {
      return null;
    }
    const decrypted = this.cryptoService.decryptJson<{ value: string }>(cipher);
    return decrypted.value ?? null;
  }

  async setGroup(
    group: string,
    payload: Record<string, unknown>,
    options: {
      secretFields?: string[];
      isPublic?: boolean;
      description?: string;
    } = {},
  ): Promise<{
    settings: Record<string, unknown>;
    auditDiff: {
      before: Record<string, unknown>;
      after: Record<string, unknown>;
    };
  }> {
    const secretFields = options.secretFields ?? [];
    const key = this.groupKey(group);

    let existing = await this.settingRepository.findOne({ where: { key } });
    const previousRaw = existing ? { ...existing.value } : {};
    const previousSecrets =
      (previousRaw.__encryptedSecrets as Record<string, string> | undefined) ??
      {};
    const nextSecrets: Record<string, string> = { ...previousSecrets };
    const nextRaw: Record<string, unknown> = { ...previousRaw };

    for (const [field, val] of Object.entries(payload)) {
      if (field === '__encryptedSecrets') {
        continue;
      }
      if (secretFields.includes(field)) {
        if (typeof val === 'string' && val.length > 0) {
          nextSecrets[field] = this.cryptoService.encryptJson({ value: val });
        } else if (val === null) {
          delete nextSecrets[field];
        }
        delete nextRaw[field];
      } else {
        nextRaw[field] = val;
      }
    }

    if (Object.keys(nextSecrets).length > 0) {
      nextRaw.__encryptedSecrets = nextSecrets;
    }

    const isPublic = options.isPublic ?? existing?.isPublic ?? false;

    if (!existing) {
      existing = this.settingRepository.create({
        key,
        value: nextRaw,
        isPublic,
        description: options.description ?? null,
      });
    } else {
      existing.value = nextRaw;
      if (options.isPublic !== undefined) {
        existing.isPublic = options.isPublic;
      }
      if (options.description !== undefined) {
        existing.description = options.description;
      }
    }

    await this.settingRepository.save(existing);
    this.invalidate(group);

    const beforeSafe = this.toSafeOutput(previousRaw, secretFields);
    const afterSafe = this.toSafeOutput(nextRaw, secretFields);

    return {
      settings: afterSafe,
      auditDiff: {
        before: redactSecrets(beforeSafe) as Record<string, unknown>,
        after: redactSecrets(afterSafe) as Record<string, unknown>,
      },
    };
  }

  invalidate(group: string): void {
    this.cache.delete(this.groupKey(group));
  }

  clearCache(): void {
    this.cache.clear();
  }

  private async loadRawGroup(group: string): Promise<CacheEntry> {
    const key = this.groupKey(group);
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached;
    }

    const row = await this.settingRepository.findOne({ where: { key } });
    const entry: CacheEntry = {
      rawValue: row?.value ?? {},
      isPublic: row?.isPublic ?? false,
      expiresAt: Date.now() + DEFAULT_CACHE_TTL_MS,
    };
    this.cache.set(key, entry);
    return entry;
  }

  private toSafeOutput(
    rawValue: Record<string, unknown>,
    secretFields: string[],
  ): Record<string, unknown> {
    const encryptedMap =
      (rawValue.__encryptedSecrets as Record<string, string> | undefined) ?? {};
    const output: Record<string, unknown> = {};

    for (const [k, v] of Object.entries(rawValue)) {
      if (k === '__encryptedSecrets' || secretFields.includes(k)) {
        continue;
      }
      output[k] = v;
    }

    for (const secretField of secretFields) {
      output[`${secretField}Configured`] = Boolean(encryptedMap[secretField]);
    }

    return output;
  }

  private groupKey(group: string): string {
    return group.startsWith('settings.') ? group : `settings.${group}`;
  }
}
