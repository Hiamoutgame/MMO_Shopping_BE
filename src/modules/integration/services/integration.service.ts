import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, FindOptionsWhere, Repository } from 'typeorm';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { redactSecrets } from '../../../common/utils/redact';
import { AuditService } from '../../system/services/audit.service';
import {
  CreateIntegrationEndpointDto,
  QueryIntegrationEndpointsDto,
  RotateCredentialsDto,
  TestIntegrationEndpointDto,
  UpdateIntegrationEndpointDto,
} from '../dto/integration-endpoint.dto';
import { IntegrationEndpoint } from '../entities/integration-endpoint.entity';
import { IntegrationAuthType } from '../enums/integration-auth-type.enum';

@Injectable()
export class IntegrationService {
  constructor(
    @InjectRepository(IntegrationEndpoint)
    private readonly endpointRepository: Repository<IntegrationEndpoint>,
    private readonly cryptoService: CryptoService,
    private readonly auditService: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  async findAll(query: QueryIntegrationEndpointsDto) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const pageSize = query.pageSize && query.pageSize > 0 ? query.pageSize : 20;
    const where: FindOptionsWhere<IntegrationEndpoint> = {};
    if (query.active !== undefined) {
      where.isActive = query.active;
    }

    const [items, total] = await this.endpointRepository.findAndCount({
      where,
      order: { priority: 'ASC', createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return {
      items: items.map((item) => this.toSafeResponse(item)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async findOne(id: string) {
    const endpoint = await this.endpointRepository.findOne({ where: { id } });
    if (!endpoint) {
      throw this.notFound(id);
    }
    return { integrationEndpoint: this.toSafeResponse(endpoint) };
  }

  async create(
    adminAccountId: string,
    dto: CreateIntegrationEndpointDto,
    ipAddress?: string | null,
  ) {
    const existing = await this.endpointRepository.findOne({
      where: { code: dto.code },
      withDeleted: true,
    });
    if (existing) {
      throw new ConflictException({
        success: false,
        data: null,
        message: `Integration endpoint code "${dto.code}" already exists.`,
        errorCode: 'CONFLICT',
      });
    }

    const encryptedCredentials = dto.credentials
      ? this.cryptoService.encryptJson(dto.credentials)
      : null;

    const saved = await this.dataSource.transaction(async (manager) => {
      const entity = manager.create(IntegrationEndpoint, {
        code: dto.code,
        name: dto.name,
        baseUrl: dto.baseUrl,
        submitPath: dto.submitPath || '/',
        callbackPath: dto.callbackPath || null,
        authType: dto.authType,
        encryptedCredentials,
        secretKeyVersion: 1,
        timeoutMs: dto.timeoutMs,
        priority: dto.priority,
        isActive: dto.active,
        metadata: dto.metadata || null,
      });
      const created = await manager.save(IntegrationEndpoint, entity);

      await this.auditService.log({
        adminAccountId,
        action: 'INTEGRATION_ENDPOINT_CREATED',
        targetType: 'INTEGRATION_ENDPOINT',
        targetId: created.id,
        metadata: {
          code: created.code,
          name: created.name,
          authType: created.authType,
          credentialsConfigured: Boolean(encryptedCredentials),
        },
        ipAddress,
        manager,
      });

      return created;
    });

    return { integrationEndpoint: { id: saved.id } };
  }

  async update(
    id: string,
    adminAccountId: string,
    dto: UpdateIntegrationEndpointDto,
    ipAddress?: string | null,
  ) {
    const updated = await this.dataSource.transaction(async (manager) => {
      const endpoint = await manager.findOne(IntegrationEndpoint, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!endpoint) {
        throw this.notFound(id);
      }

      if (dto.name !== undefined) endpoint.name = dto.name;
      if (dto.baseUrl !== undefined) endpoint.baseUrl = dto.baseUrl;
      if (dto.submitPath !== undefined) endpoint.submitPath = dto.submitPath;
      if (dto.callbackPath !== undefined)
        endpoint.callbackPath = dto.callbackPath;
      if (dto.authType !== undefined) endpoint.authType = dto.authType;
      if (dto.timeoutMs !== undefined) endpoint.timeoutMs = dto.timeoutMs;
      if (dto.priority !== undefined) endpoint.priority = dto.priority;
      if (dto.active !== undefined) endpoint.isActive = dto.active;
      if (dto.metadata !== undefined) endpoint.metadata = dto.metadata;

      const saved = await manager.save(IntegrationEndpoint, endpoint);

      await this.auditService.log({
        adminAccountId,
        action: 'INTEGRATION_ENDPOINT_UPDATED',
        targetType: 'INTEGRATION_ENDPOINT',
        targetId: saved.id,
        metadata: { ...dto },
        ipAddress,
        manager,
      });

      return saved;
    });

    return { integrationEndpoint: { id: updated.id } };
  }

  async softDelete(
    id: string,
    adminAccountId: string,
    ipAddress?: string | null,
  ) {
    await this.dataSource.transaction(async (manager) => {
      const endpoint = await manager.findOne(IntegrationEndpoint, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!endpoint) {
        throw this.notFound(id);
      }

      await manager.softDelete(IntegrationEndpoint, id);

      await this.auditService.log({
        adminAccountId,
        action: 'INTEGRATION_ENDPOINT_DELETED',
        targetType: 'INTEGRATION_ENDPOINT',
        targetId: id,
        metadata: { code: endpoint.code },
        ipAddress,
        manager,
      });
    });

    return { deleted: true };
  }

  async rotateCredentials(
    id: string,
    adminAccountId: string,
    dto: RotateCredentialsDto,
    ipAddress?: string | null,
  ) {
    const encryptedCredentials = this.cryptoService.encryptJson(
      dto.credentials,
    );

    const updated = await this.dataSource.transaction(async (manager) => {
      const endpoint = await manager.findOne(IntegrationEndpoint, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!endpoint) {
        throw this.notFound(id);
      }

      endpoint.encryptedCredentials = encryptedCredentials;
      endpoint.secretKeyVersion += 1;
      const saved = await manager.save(IntegrationEndpoint, endpoint);

      await this.auditService.log({
        adminAccountId,
        action: 'INTEGRATION_ENDPOINT_CREDENTIALS_ROTATED',
        targetType: 'INTEGRATION_ENDPOINT',
        targetId: saved.id,
        metadata: {
          secretKeyVersion: saved.secretKeyVersion,
          credentialsConfigured: true,
        },
        ipAddress,
        manager,
      });

      return saved;
    });

    return {
      integrationEndpoint: {
        id: updated.id,
        secretKeyVersion: updated.secretKeyVersion,
      },
    };
  }

  async testConnection(
    id: string,
    adminAccountId: string,
    dto: TestIntegrationEndpointDto,
    ipAddress?: string | null,
  ) {
    // Load endpoint outside any DB transaction before performing network I/O.
    const endpoint = await this.endpointRepository.findOne({ where: { id } });
    if (!endpoint) {
      throw this.notFound(id);
    }

    const credentials = endpoint.encryptedCredentials
      ? this.cryptoService.decryptJson<Record<string, unknown>>(
          endpoint.encryptedCredentials,
        )
      : {};

    const url = `${endpoint.baseUrl.replace(/\/+$/, '')}/${endpoint.submitPath.replace(/^\/+/, '')}`;
    const body = JSON.stringify(dto.samplePayload ?? { ping: true });
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };

    if (
      endpoint.authType === IntegrationAuthType.API_KEY &&
      typeof credentials.apiKey === 'string'
    ) {
      const headerName =
        typeof credentials.headerName === 'string'
          ? credentials.headerName
          : 'X-Api-Key';
      headers[headerName] = credentials.apiKey;
    } else if (
      endpoint.authType === IntegrationAuthType.BEARER_TOKEN &&
      typeof credentials.token === 'string'
    ) {
      headers['Authorization'] = `Bearer ${credentials.token}`;
    } else if (
      endpoint.authType === IntegrationAuthType.HMAC &&
      typeof credentials.secret === 'string'
    ) {
      const timestamp = String(Date.now());
      headers['X-Timestamp'] = timestamp;
      headers['X-Signature'] = this.cryptoService.signHmac(
        body,
        timestamp,
        credentials.secret,
      );
    }

    const startedAt = Date.now();
    let ok = false;
    let statusCode: number | null = null;
    let errorMessage: string | null = null;

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(endpoint.timeoutMs),
      });
      statusCode = response.status;
      ok = response.ok;
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : 'Request failed';
    }

    const latencyMs = Date.now() - startedAt;

    await this.auditService.log({
      adminAccountId,
      action: 'INTEGRATION_ENDPOINT_TESTED',
      targetType: 'INTEGRATION_ENDPOINT',
      targetId: endpoint.id,
      metadata: {
        ok,
        statusCode,
        latencyMs,
        error: errorMessage,
      },
      ipAddress,
    });

    return {
      testResult: {
        id: endpoint.id,
        ok,
        statusCode,
        latencyMs,
        ...(errorMessage ? { error: errorMessage } : {}),
      },
    };
  }

  toSafeResponse(endpoint: IntegrationEndpoint) {
    return {
      id: endpoint.id,
      code: endpoint.code,
      name: endpoint.name,
      baseUrl: endpoint.baseUrl,
      submitPath: endpoint.submitPath,
      callbackPath: endpoint.callbackPath ?? null,
      authType: endpoint.authType,
      credentialsConfigured: Boolean(endpoint.encryptedCredentials),
      secretKeyVersion: endpoint.secretKeyVersion,
      timeoutMs: endpoint.timeoutMs,
      priority: endpoint.priority,
      active: endpoint.isActive,
      metadata: endpoint.metadata ? redactSecrets(endpoint.metadata) : null,
      createdAt: endpoint.createdAt,
      updatedAt: endpoint.updatedAt,
    };
  }

  private notFound(id: string) {
    return new NotFoundException({
      success: false,
      data: null,
      message: `Integration endpoint ${id} not found.`,
      errorCode: 'NOT_FOUND',
    });
  }
}
