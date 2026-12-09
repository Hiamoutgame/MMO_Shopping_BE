import { ConflictException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { AuditService } from '../../system/services/audit.service';
import { IntegrationEndpoint } from '../entities/integration-endpoint.entity';
import { IntegrationAuthType } from '../enums/integration-auth-type.enum';
import { IntegrationService } from './integration.service';

describe('IntegrationService', () => {
  const createService = () => {
    const endpointRepo = {
      findAndCount: jest.fn(),
      findOne: jest.fn(),
    };
    const cryptoService = {
      encryptJson: jest.fn().mockReturnValue('v1:iv:tag:enc'),
      decryptJson: jest.fn().mockReturnValue({ apiKey: 'secret-key-123' }),
      signHmac: jest.fn().mockReturnValue('hmac-sig'),
    };
    const auditService = {
      log: jest.fn().mockResolvedValue(undefined),
    };
    const manager = {
      create: jest.fn((_e: unknown, data: unknown) => data),
      save: jest.fn((_e: unknown, data: Record<string, unknown>) => ({
        id: 'ep-1',
        ...data,
      })),
      findOne: jest.fn(),
      softDelete: jest.fn().mockResolvedValue({ affected: 1 }),
    };
    const dataSource = {
      transaction: jest.fn((cb: (m: typeof manager) => Promise<unknown>) =>
        cb(manager),
      ),
    };

    const service = new IntegrationService(
      endpointRepo as unknown as Repository<IntegrationEndpoint>,
      cryptoService as unknown as CryptoService,
      auditService as unknown as AuditService,
      dataSource as unknown as DataSource,
    );

    return {
      service,
      endpointRepo,
      cryptoService,
      auditService,
      manager,
      dataSource,
    };
  };

  it('never exposes encryptedCredentials or plaintext secrets in list/detail', async () => {
    const { service, endpointRepo } = createService();
    endpointRepo.findOne.mockResolvedValue({
      id: 'ep-1',
      code: 'BUFF_TOOL_1',
      name: 'Buff Tool 1',
      baseUrl: 'https://tool.example.com',
      submitPath: '/submit',
      authType: IntegrationAuthType.API_KEY,
      encryptedCredentials: 'v1:secret-cipher',
      secretKeyVersion: 2,
      timeoutMs: 5000,
      priority: 1,
      isActive: true,
      metadata: { apiKey: 'plain-should-be-redacted', note: 'ok' },
    });

    const result = await service.findOne('ep-1');
    const serialized = JSON.stringify(result);

    expect(result.integrationEndpoint.credentialsConfigured).toBe(true);
    expect(serialized).not.toContain('encryptedCredentials');
    expect(serialized).not.toContain('v1:secret-cipher');
    expect(serialized).not.toContain('plain-should-be-redacted');
  });

  it('rejects duplicate code on create', async () => {
    const { service, endpointRepo } = createService();
    endpointRepo.findOne.mockResolvedValue({ id: 'existing' });

    await expect(
      service.create('admin-1', {
        code: 'DUP',
        name: 'Dup',
        baseUrl: 'https://tool.example.com',
        authType: IntegrationAuthType.NONE,
        timeoutMs: 5000,
        priority: 1,
        active: true,
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('encrypts credentials and logs audit without plaintext on create and rotate', async () => {
    const { service, endpointRepo, cryptoService, auditService, manager } =
      createService();
    endpointRepo.findOne.mockResolvedValue(null);

    await service.create('admin-1', {
      code: 'TOOL_A',
      name: 'Tool A',
      baseUrl: 'https://tool.example.com',
      authType: IntegrationAuthType.API_KEY,
      credentials: { apiKey: 'super-secret-value' },
      timeoutMs: 5000,
      priority: 1,
      active: true,
    });

    expect(cryptoService.encryptJson).toHaveBeenCalledWith({
      apiKey: 'super-secret-value',
    });
    expect(auditService.log).toHaveBeenCalled();
    expect(JSON.stringify(auditService.log.mock.calls[0])).not.toContain(
      'super-secret-value',
    );

    manager.findOne.mockResolvedValue({
      id: 'ep-1',
      secretKeyVersion: 1,
    });
    const rotated = await service.rotateCredentials('ep-1', 'admin-1', {
      credentials: { apiKey: 'new-secret-value' },
    });
    expect(rotated.integrationEndpoint.secretKeyVersion).toBe(2);
    expect(JSON.stringify(auditService.log.mock.calls[1])).not.toContain(
      'new-secret-value',
    );
  });

  it('runs testConnection outside any DB transaction and soft-deletes cleanly', async () => {
    const { service, endpointRepo, dataSource, auditService, manager } =
      createService();
    endpointRepo.findOne.mockResolvedValue({
      id: 'ep-1',
      code: 'TOOL_A',
      baseUrl: 'https://tool.example.com',
      submitPath: '/ping',
      authType: IntegrationAuthType.API_KEY,
      encryptedCredentials: 'v1:iv:tag:enc',
      timeoutMs: 1000,
    });

    const originalFetch = global.fetch;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
    }) as typeof fetch;

    try {
      const testRes = await service.testConnection('ep-1', 'admin-1', {});
      expect(testRes.testResult.ok).toBe(true);
      expect(testRes.testResult.statusCode).toBe(200);
      expect(dataSource.transaction).not.toHaveBeenCalled();
      expect(auditService.log).toHaveBeenCalled();
    } finally {
      global.fetch = originalFetch;
    }

    manager.findOne.mockResolvedValue({ id: 'ep-1', code: 'TOOL_A' });
    const delRes = await service.softDelete('ep-1', 'admin-1');
    expect(delRes).toEqual({ deleted: true });
    expect(manager.softDelete).toHaveBeenCalledWith(
      IntegrationEndpoint,
      'ep-1',
    );
  });
});
