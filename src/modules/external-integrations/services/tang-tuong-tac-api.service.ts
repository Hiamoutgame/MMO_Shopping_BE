import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom, retry } from 'rxjs';

export type TangTuongTacOrderType = 'Default' | 'Custom Comments';

type OrderInput = { serviceId: number; link: string } & (
  | { type: 'Default'; quantity: number }
  | { type: 'Custom Comments'; comments: string }
);

export interface ProviderService {
  serviceId: number;
  name: string;
  category: string;
  platform: string;
  type: TangTuongTacOrderType;
  // USD, theo đơn vị nhà cung cấp công bố.
  rate: string;
  min: number;
  max: number;
}

export class TangTuongTacOrderRejected extends Error {}
export class TangTuongTacOrderUnconfirmed extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function integer(value: unknown): number | undefined {
  if (typeof value === 'string' && /^-?\d+$/.test(value)) value = Number(value);
  return typeof value === 'number' && Number.isSafeInteger(value)
    ? value
    : undefined;
}

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number'
    ? String(value).trim()
    : '';
}

@Injectable()
export class TangTuongTacApiService {
  private readonly apiUrl: string;
  private readonly apiKey: string | undefined;

  constructor(
    private readonly httpService: HttpService,
    configService: ConfigService,
  ) {
    this.apiUrl =
      configService.get<string>('TANG_TUONG_TAC_API_URL') ||
      'https://tangtuongtacviet.com/api/v2';
    this.apiKey = configService.get<string>('TANG_TUONG_TAC_API_KEY')?.trim();
  }

  ensureConfigured(): string {
    if (!this.apiKey) {
      throw new ServiceUnavailableException(
        'Dịch vụ buff đang tạm ngưng nhận đơn. Vui lòng thử lại sau.',
      );
    }
    return this.apiKey;
  }

  async getServices(): Promise<unknown[]> {
    const response = await this.read('services');
    if (!Array.isArray(response)) {
      throw new ServiceUnavailableException('Invalid provider service list');
    }
    return response as unknown[];
  }

  /** Chỉ gồm dịch vụ mà hệ thống đặt đơn được. */
  async listOrderableServices(): Promise<ProviderService[]> {
    const services = await this.getServices();
    return services.flatMap((entry) => {
      const service = this.parseService(entry);
      return service ? [service] : [];
    });
  }

  async getServiceConfiguration(
    serviceId: number,
  ): Promise<ProviderService | null> {
    const services = await this.listOrderableServices();
    return services.find((entry) => entry.serviceId === serviceId) ?? null;
  }

  private parseService(entry: unknown): ProviderService | null {
    if (!isRecord(entry)) return null;
    const { type } = entry;
    const serviceId = integer(entry.service);
    const min = integer(entry.min);
    const max = integer(entry.max);
    if (
      serviceId === undefined ||
      (type !== 'Default' && type !== 'Custom Comments') ||
      min === undefined ||
      max === undefined ||
      min < 1 ||
      max < min
    ) {
      return null;
    }
    return {
      serviceId,
      name: text(entry.name),
      category: text(entry.category),
      platform: text(entry.platform),
      type,
      rate: text(entry.rate),
      min,
      max,
    };
  }

  async createOrder(input: OrderInput): Promise<{ order: number }> {
    const fields: Record<string, string> = {
      service: String(input.serviceId),
      link: input.link,
    };
    if (input.type === 'Default') fields.quantity = String(input.quantity);
    else fields.comments = input.comments;

    const key = this.ensureConfigured();
    let data: unknown;
    try {
      data = (await firstValueFrom(this.post(key, 'add', fields))).data;
    } catch {
      throw new TangTuongTacOrderUnconfirmed(
        'Provider order outcome is unknown',
      );
    }
    if (isRecord(data)) {
      const order = integer(data.order);
      if (order !== undefined && order > 0) return { order };
      if (typeof data.error === 'string' && data.error.trim()) {
        throw new TangTuongTacOrderRejected('Provider rejected the order');
      }
    }
    throw new TangTuongTacOrderUnconfirmed(
      'Provider did not return a valid order ID',
    );
  }

  async getOrderStatus(orderId: number) {
    const data = await this.read('status', { order: String(orderId) });
    if (isRecord(data) && typeof data.status === 'string') {
      const remains = integer(data.remains);
      if (remains !== undefined) {
        return {
          status: data.status,
          remains,
          charge: typeof data.charge === 'string' ? data.charge : null,
          start_count: integer(data.start_count) ?? null,
        };
      }
    }
    throw new ServiceUnavailableException('Invalid provider order status');
  }

  async getBalance(): Promise<number> {
    const data = await this.read('balance');
    if (
      isRecord(data) &&
      typeof data.balance === 'string' &&
      data.balance.trim()
    ) {
      const balance = Number(data.balance);
      if (Number.isFinite(balance)) return balance;
    }
    throw new ServiceUnavailableException('Invalid provider balance');
  }

  private async read(
    action: string,
    fields: Record<string, string> = {},
  ): Promise<unknown> {
    const key = this.ensureConfigured();
    try {
      const response = await firstValueFrom(
        this.post(key, action, fields).pipe(retry({ count: 3, delay: 1000 })),
      );
      return response.data;
    } catch {
      throw new ServiceUnavailableException('External service unavailable');
    }
  }

  private post(key: string, action: string, fields: Record<string, string>) {
    return this.httpService.post<unknown>(
      this.apiUrl,
      new URLSearchParams({ key, action, ...fields }).toString(),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 30_000,
      },
    );
  }
}
