import { Repository } from 'typeorm';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { SystemSetting } from '../entities/system-setting.entity';
import { SettingsService } from './settings.service';

describe('SettingsService', () => {
  const createService = () => {
    let storedRow: Partial<SystemSetting> | null = null;
    const repo = {
      findOne: jest.fn(() => Promise.resolve(storedRow)),
      create: jest.fn((data: Partial<SystemSetting>) => ({ ...data })),
      save: jest.fn((data: Partial<SystemSetting>) => {
        storedRow = { ...data };
        return Promise.resolve(storedRow);
      }),
    };
    const encryptedStore = new Map<string, { value: string }>();
    const cryptoService = {
      encryptJson: jest.fn((val: { value: string }) => {
        const cipher = `v1:cipher:${encryptedStore.size + 1}`;
        encryptedStore.set(cipher, val);
        return cipher;
      }),
      decryptJson: jest.fn(
        (cipher: string) => encryptedStore.get(cipher) ?? { value: '' },
      ),
    };

    const service = new SettingsService(
      repo as unknown as Repository<SystemSetting>,
      cryptoService as unknown as CryptoService,
    );

    return {
      service,
      repo,
      cryptoService,
      getStoredRow: () => storedRow,
    };
  };

  it('encrypts secrets on write and never exposes plaintext on read', async () => {
    const { service, cryptoService, getStoredRow } = createService();

    const writeRes = await service.setGroup(
      'smtp',
      {
        host: 'smtp.example.com',
        port: 587,
        password: 'super-secret-password',
      },
      { secretFields: ['password'] },
    );

    expect(cryptoService.encryptJson).toHaveBeenCalledWith({
      value: 'super-secret-password',
    });
    expect(JSON.stringify(getStoredRow())).not.toContain(
      'super-secret-password',
    );
    expect(writeRes.settings).toEqual({
      host: 'smtp.example.com',
      port: 587,
      passwordConfigured: true,
    });
    expect(JSON.stringify(writeRes.auditDiff)).not.toContain(
      'super-secret-password',
    );

    const readRes = await service.getGroup('smtp', ['password']);
    expect(readRes).toEqual({
      host: 'smtp.example.com',
      port: 587,
      passwordConfigured: true,
    });
    expect(JSON.stringify(readRes)).not.toContain('super-secret-password');
    await expect(service.getDecryptedSecret('smtp', 'password')).resolves.toBe(
      'super-secret-password',
    );
  });

  it('caches reads and invalidates cache after write', async () => {
    const { service, repo } = createService();

    await service.getGroup('general');
    await service.getGroup('general');
    expect(repo.findOne).toHaveBeenCalledTimes(1);

    await service.setGroup('general', { siteName: 'MMO Shop' });
    const updated = await service.getGroup('general');
    expect(updated).toEqual({ siteName: 'MMO Shop' });
    expect(repo.findOne).toHaveBeenCalledTimes(3);
  });
});
