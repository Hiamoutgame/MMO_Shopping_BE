import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Not, Repository } from 'typeorm';
import { InjectQueue } from '@nestjs/bull';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { Queue } from 'bull';
import { CryptoService } from '../../../common/crypto/crypto.service';
import { formatMoney, money } from '../../../common/utils/money';
import { slugify } from '../../../common/utils/slug';
import { BuffCampaign } from '../entities/buff-campaign.entity';
import {
  BuffRequest,
  type BuffSubmission,
} from '../entities/buff-request.entity';
import { Product } from '../../catalog/entities/product.entity';
import { ProductStatus } from '../../catalog/enums/product-status.enum';
import { PriceEngineService } from '../../pricing/services/price-engine.service';
import { CampaignStatus } from '../enums/campaign-status.enum';
import {
  ADMIN_STATUS_TRANSITIONS,
  OPEN_REQUEST_STATUSES,
  RequestStatus,
} from '../enums/request-status.enum';
import {
  CreateCampaignDto,
  UpdateCampaignDto,
  UpdateRequestStatusDto,
} from '../dto/campaign.dto';
import { CreateBuffRequestDto } from '../dto/buff-request.dto';
import { SettingsService } from '../../system/services/settings.service';
import {
  BUFF_PRICING_SETTINGS_GROUP,
  DEFAULT_BUFF_PRICING,
  sellPricePerThousand,
  type BuffPricingSettings,
} from '../buff-pricing';
import {
  TangTuongTacApiService,
  type ProviderService,
} from '../../external-integrations/services/tang-tuong-tac-api.service';

function hasCost(rate: string): boolean {
  return /^\d+(\.\d+)?$/.test(rate) && money(rate).gt(0);
}

// Gói không đặt thời hạn vẫn cần end_time vì cột này NOT NULL.
const OPEN_ENDED = new Date('2099-12-31T00:00:00.000Z');

type LifecycleAction = 'activate' | 'pause' | 'end' | 'close';

// Trạng thái được phép thực hiện từng action. COMPLETED và CLOSED không quay lại được.
const ALLOWED_FROM: Record<LifecycleAction, CampaignStatus[]> = {
  activate: [
    CampaignStatus.DRAFT,
    CampaignStatus.UPCOMING,
    CampaignStatus.PAUSED,
  ],
  pause: [CampaignStatus.UPCOMING, CampaignStatus.ACTIVE],
  end: [CampaignStatus.UPCOMING, CampaignStatus.ACTIVE, CampaignStatus.PAUSED],
  close: [
    CampaignStatus.DRAFT,
    CampaignStatus.UPCOMING,
    CampaignStatus.ACTIVE,
    CampaignStatus.PAUSED,
    CampaignStatus.COMPLETED,
    CampaignStatus.ENDED,
  ],
};

// Target TikTok không bao giờ rời server ở dạng đầy đủ, chỉ có hash và encrypted.
export interface RequestView {
  id: string;
  campaignId: string;
  targetMasked: string;
  requestedQuantity: number;
  completedQuantity: number;
  failedQuantity: number;
  status: RequestStatus;
  unitPrice: string;
  currency: string;
  joinedAt: Date;
  cancelledAt: Date | null;
}

// statusHistory chứa accountId và ghi chú nội bộ của admin nên chỉ admin thấy.
export interface AdminRequestView extends RequestView {
  accountId: string;
  orderId: string | null;
  statusHistory: StatusHistoryEntry[];
}

// Lưu trong metadata.statusHistory để biết ai đổi trạng thái, lúc nào.
export interface StatusHistoryEntry {
  from: RequestStatus;
  to: RequestStatus;
  at: string;
  by: string;
  note?: string;
}

export interface MyRequestView extends RequestView {
  campaign: { id: string; name: string; slug: string } | null;
}

export interface CampaignRequestView extends AdminRequestView {
  account: { id: string; email: string; name: string } | null;
}

@Injectable()
export class BuffTuongTacService {
  private readonly logger = new Logger(BuffTuongTacService.name);
  private pendingSweepNeeded = true;
  private lastRepricedRates: string | null = null;

  constructor(
    @InjectRepository(BuffCampaign)
    private campaignRepo: Repository<BuffCampaign>,
    @InjectRepository(BuffRequest)
    private requestRepo: Repository<BuffRequest>,
    @InjectRepository(Product)
    private productRepo: Repository<Product>,
    private priceEngine: PriceEngineService,
    private cryptoService: CryptoService,
    private externalApi: TangTuongTacApiService,
    @InjectQueue('buff-requests')
    private requestQueue: Queue,
    private settingsService: SettingsService,
  ) {}

  async createCampaign(dto: CreateCampaignDto): Promise<BuffCampaign> {
    const startTime = dto.startTime ? new Date(dto.startTime) : new Date();
    const endTime = dto.endTime ? new Date(dto.endTime) : OPEN_ENDED;
    const slug =
      dto.slug ??
      `${slugify(dto.name).slice(0, 200) || 'goi-buff'}-${randomUUID().slice(0, 8)}`;

    if (startTime >= endTime) {
      throw new BadRequestException('Start time must be before end time');
    }

    const { productId } = dto;
    if (!productId && dto.externalServiceId == null) {
      throw new BadRequestException('Chọn một dịch vụ của nhà cung cấp.');
    }
    if (productId) {
      const product = await this.productRepo.findOne({
        where: { id: productId },
      });
      if (!product) {
        throw new NotFoundException(`Product with ID "${productId}" not found`);
      }
    }

    const existing = await this.campaignRepo.findOne({
      where: { slug },
    });

    if (existing) {
      throw new BadRequestException(
        `Campaign with slug "${slug}" already exists`,
      );
    }

    const resolved =
      dto.externalServiceId != null
        ? await this.resolveExternalService(
            dto.externalServiceId,
            dto.maxQuantityPerOrder,
          )
        : null;
    const external = resolved?.columns;
    const maxQuantityPerOrder =
      dto.maxQuantityPerOrder ?? external?.externalMaxQuantity;
    if (maxQuantityPerOrder === undefined) {
      throw new BadRequestException(
        'maxQuantityPerOrder is required without a provider service',
      );
    }

    const campaign = this.campaignRepo.create({
      productId,
      name: dto.name,
      slug,
      description: dto.description,
      imageUrl: dto.imageUrl,
      buffType: dto.buffType,
      maxQuantityPerOrder,
      platform: dto.platform?.trim(),
      ...external,
      startTime,
      endTime,
      status: CampaignStatus.DRAFT,
    });

    return this.saveCampaign(
      campaign,
      resolved && !productId
        ? sellPricePerThousand(resolved.rate, await this.getPricingSettings())
        : undefined,
    );
  }

  async getPricingSettings(): Promise<BuffPricingSettings> {
    const stored = await this.settingsService.getGroup(
      BUFF_PRICING_SETTINGS_GROUP,
    );
    const pick = (key: keyof BuffPricingSettings): number => {
      const value = stored[key];
      return typeof value === 'number' ? value : DEFAULT_BUFF_PRICING[key];
    };
    return {
      usdToVnd: pick('usdToVnd'),
      commissionPercent: pick('commissionPercent'),
    };
  }

  async updatePricingSettings(settings: BuffPricingSettings) {
    await this.settingsService.setGroup(BUFF_PRICING_SETTINGS_GROUP, {
      usdToVnd: settings.usdToVnd,
      commissionPercent: settings.commissionPercent,
    });
    return { settings, ...(await this.repriceAll()) };
  }

  // Giá nhà cung cấp thay đổi thì giá bán đổi theo. Chỉ chạm DB khi bảng giá
  // khác lần trước, để Neon được ngủ giữa các lần kiểm tra.
  @Cron('0 0 * * * *', { waitForCompletion: true })
  async refreshPrices(): Promise<void> {
    try {
      const services = await this.externalApi.listOrderableServices();
      const rates = JSON.stringify(
        services
          .map((s) => [s.serviceId, s.rate] as const)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
      );
      if (rates === this.lastRepricedRates) return;
      await this.repriceAll(services);
      this.lastRepricedRates = rates;
    } catch (error) {
      this.logger.warn(`Không cập nhật được giá buff: ${String(error)}`);
    }
  }

  async repriceAll(
    prefetchedServices?: Awaited<
      ReturnType<TangTuongTacApiService['listOrderableServices']>
    >,
  ): Promise<{ updated: number; unavailable: string[] }> {
    const [settings, services, campaigns] = await Promise.all([
      this.getPricingSettings(),
      prefetchedServices ?? this.externalApi.listOrderableServices(),
      this.campaignRepo.find({ where: { externalServiceId: Not(IsNull()) } }),
    ]);
    const rates = new Map(services.map((s) => [s.serviceId, s.rate]));
    const unavailable: string[] = [];
    let updated = 0;
    for (const campaign of campaigns) {
      const rate = rates.get(campaign.externalServiceId!);
      if (!rate || !hasCost(rate)) {
        unavailable.push(campaign.name);
        continue;
      }
      await this.saveCampaign(campaign, sellPricePerThousand(rate, settings));
      updated += 1;
    }
    return { updated, unavailable };
  }

  async findAll(): Promise<BuffCampaign[]> {
    return this.campaignRepo.find({
      relations: { product: true },
      order: { createdAt: 'DESC' },
    });
  }

  listProviderServices(): Promise<ProviderService[]> {
    return this.externalApi.listOrderableServices();
  }

  private async saveCampaign(
    campaign: BuffCampaign,
    pricePerThousand?: string,
  ): Promise<BuffCampaign> {
    try {
      if (!pricePerThousand) return await this.campaignRepo.save(campaign);
      return await this.campaignRepo.manager.transaction(async (manager) => {
        const product = await this.savePricingProduct(
          manager,
          campaign,
          formatMoney(money(pricePerThousand).div(1000)),
        );
        campaign.productId = product.id;
        campaign.product = product;
        return manager.save(BuffCampaign, campaign);
      });
    } catch (error) {
      if (this.isUniqueViolation(error)) {
        throw new ConflictException({
          success: false,
          data: null,
          message: 'Dịch vụ này đã có gói buff. Hãy sửa gói đang có.',
          errorCode: 'CAMPAIGN_SERVICE_IN_USE',
        });
      }
      throw error;
    }
  }

  /**
   * Giá gói nằm ở basePrice của một sản phẩm ẩn chỉ thuộc về gói đó. Gói cũ trỏ
   * tới sản phẩm bán thật thì được tách ra, không sửa giá của sản phẩm kia.
   */
  private async savePricingProduct(
    manager: EntityManager,
    campaign: BuffCampaign,
    basePrice: string,
  ): Promise<Product> {
    const slug = `buff-${campaign.slug}`.slice(0, 255);
    const owned = await manager.findOne(Product, { where: { slug } });
    return manager.save(
      Product,
      manager.create(Product, {
        ...owned,
        name: campaign.name,
        slug,
        status: ProductStatus.INACTIVE,
        basePrice,
      }),
    );
  }

  async findPublished(): Promise<BuffCampaign[]> {
    return this.campaignRepo.find({
      where: { status: Not(CampaignStatus.DRAFT) },
      relations: { product: true },
      order: { startTime: 'DESC' },
    });
  }

  async findOnePublished(
    key: { id: string } | { slug: string },
  ): Promise<BuffCampaign> {
    const campaign = await this.campaignRepo.findOne({
      where: { ...key, status: Not(CampaignStatus.DRAFT) },
      relations: { product: true },
    });
    if (!campaign) throw new NotFoundException('Campaign not found');
    return campaign;
  }

  async findActive(): Promise<BuffCampaign[]> {
    const now = new Date();
    return this.campaignRepo
      .createQueryBuilder('campaign')
      .leftJoinAndSelect('campaign.product', 'product')
      .where('campaign.status = :status', { status: CampaignStatus.ACTIVE })
      .andWhere('campaign.startTime <= :now', { now })
      .andWhere('campaign.endTime >= :now', { now })
      .andWhere("campaign.platform <> ''")
      .andWhere('campaign.externalServiceId IS NOT NULL')
      .andWhere('campaign.externalServiceType IS NOT NULL')
      .andWhere('campaign.externalMinQuantity IS NOT NULL')
      .andWhere('campaign.externalMaxQuantity IS NOT NULL')
      .orderBy('campaign.startTime', 'DESC')
      .getMany();
  }

  async findById(id: string): Promise<BuffCampaign> {
    const campaign = await this.campaignRepo.findOne({
      where: { id },
      relations: { product: true },
    });

    if (!campaign) {
      throw new NotFoundException(`Campaign with ID "${id}" not found`);
    }

    return campaign;
  }

  async updateCampaign(
    id: string,
    dto: UpdateCampaignDto,
  ): Promise<BuffCampaign> {
    const campaign = await this.findById(id);

    const startTime = dto.startTime
      ? new Date(dto.startTime)
      : campaign.startTime;
    const endTime = dto.endTime ? new Date(dto.endTime) : campaign.endTime;

    if (startTime >= endTime) {
      throw new BadRequestException('Start time must be before end time');
    }

    if (dto.name !== undefined) campaign.name = dto.name;
    if (dto.description !== undefined) campaign.description = dto.description;
    if (dto.imageUrl !== undefined) campaign.imageUrl = dto.imageUrl;
    if (dto.maxQuantityPerOrder !== undefined)
      campaign.maxQuantityPerOrder = dto.maxQuantityPerOrder;
    if (dto.platform != null) campaign.platform = dto.platform.trim();
    const externalServiceId =
      dto.externalServiceId ?? campaign.externalServiceId;
    let pricePerThousand: string | undefined;
    if (externalServiceId != null) {
      const resolved = await this.resolveExternalService(
        externalServiceId,
        campaign.maxQuantityPerOrder,
      );
      Object.assign(campaign, resolved.columns);
      pricePerThousand = sellPricePerThousand(
        resolved.rate,
        await this.getPricingSettings(),
      );
    }
    if (dto.buffType !== undefined) campaign.buffType = dto.buffType;
    campaign.startTime = startTime;
    campaign.endTime = endTime;

    return this.saveCampaign(campaign, pricePerThousand);
  }

  async joinCampaign(
    campaignId: string,
    accountId: string,
    dto: CreateBuffRequestDto,
  ): Promise<BuffRequest> {
    if (dto.campaignId != null && dto.campaignId !== campaignId) {
      throw new BadRequestException('Campaign ID must match the URL');
    }
    if (dto.accountId && dto.accountId !== accountId) {
      throw new ForbiddenException(
        'Cannot join a campaign on behalf of another account',
      );
    }

    const campaign = await this.campaignRepo.findOne({
      where: { id: campaignId },
    });

    if (!campaign) {
      throw new NotFoundException(`Campaign with ID "${campaignId}" not found`);
    }

    if (campaign.status !== CampaignStatus.ACTIVE) {
      throw new BadRequestException('Campaign is not active');
    }

    const now = new Date();
    if (now < campaign.startTime || now > campaign.endTime) {
      throw new BadRequestException('Campaign is not currently running');
    }

    const {
      externalServiceId,
      externalServiceType,
      externalMinQuantity,
      externalMaxQuantity,
    } = campaign;
    if (
      !campaign.platform ||
      !externalServiceId ||
      !externalServiceType ||
      externalMinQuantity == null ||
      externalMaxQuantity == null
    ) {
      throw new BadRequestException(
        'Campaign is not configured for automatic buff orders',
      );
    }
    if (
      dto.platform != null &&
      dto.platform.toLowerCase() !== campaign.platform.toLowerCase()
    ) {
      throw new BadRequestException(
        'Platform must match the selected campaign',
      );
    }

    let quantity: number;
    let externalSubmission: BuffSubmission;
    if (externalServiceType === 'Custom Comments') {
      if (
        dto.requestedQuantity != null ||
        !dto.comments?.length ||
        dto.comments.some(
          (comment) => !comment.trim() || /[\r\n]/.test(comment),
        )
      ) {
        throw new BadRequestException(
          'Provide one non-empty comment per entry without a quantity',
        );
      }
      quantity = dto.comments.length;
      externalSubmission = {
        type: externalServiceType,
        serviceId: externalServiceId,
        encryptedComments: this.cryptoService.encryptJson(
          dto.comments.map((comment) => comment.trim()),
        ),
      };
    } else {
      if (
        dto.comments != null ||
        dto.requestedQuantity == null ||
        !Number.isSafeInteger(dto.requestedQuantity)
      ) {
        throw new BadRequestException(
          'Provide an integer quantity without comments',
        );
      }
      quantity = dto.requestedQuantity;
      externalSubmission = {
        type: externalServiceType,
        serviceId: externalServiceId,
      };
    }
    const max = Math.min(campaign.maxQuantityPerOrder, externalMaxQuantity);
    if (quantity < externalMinQuantity || quantity > max) {
      throw new BadRequestException(
        `Quantity must be between ${externalMinQuantity} and ${max}`,
      );
    }

    const targetAccountHash = this.cryptoService.hashLookup(dto.targetAccount);
    await this.assertTargetNotOpen(campaignId, targetAccountHash);

    const price = await this.priceEngine.calculatePrice({
      productId: campaign.productId,
      accountId,
      quantity,
    });
    if (money(price.finalPrice).lte(0)) {
      throw new BadRequestException({
        success: false,
        data: null,
        message: 'Chiến dịch chưa được cấu hình giá.',
        errorCode: 'CAMPAIGN_PRICE_NOT_SET',
      });
    }

    try {
      const request = await this.requestRepo.save(
        this.requestRepo.create({
          campaignId,
          accountId,
          targetAccountHash,
          encryptedTarget: this.cryptoService.encryptJson(dto.targetAccount),
          requestedQuantity: quantity,
          platform: campaign.platform,
          externalSubmission,
          status: RequestStatus.PENDING,
          unitPrice: formatMoney(price.finalPrice),
          currency: 'VND',
          joinedAt: now,
        }),
      );
      await this.enqueueRequest(request.id);
      return request;
    } catch (error) {
      // Hai request cùng mã chạy song song: unique index chặn request đến sau.
      if (this.isUniqueViolation(error)) {
        throw this.targetAlreadyOpen();
      }
      throw error;
    }
  }

  private async resolveExternalService(
    serviceId: number,
    campaignMax?: number,
  ) {
    const service = await this.externalApi.getServiceConfiguration(serviceId);
    if (!service || (campaignMax ?? service.max) < service.min) {
      throw new BadRequestException(
        'Select a supported provider service with a valid quantity range',
      );
    }
    if (!hasCost(service.rate)) {
      throw new BadRequestException('Dịch vụ này chưa có giá nhập.');
    }
    return {
      rate: service.rate,
      columns: {
        externalServiceId: serviceId,
        externalServiceType: service.type,
        externalMinQuantity: service.min,
        externalMaxQuantity: service.max,
      },
    };
  }

  private async enqueueRequest(id: string) {
    try {
      await this.requestQueue.add(
        'create-buff-order',
        { buffRequestId: id },
        {
          jobId: id,
          removeOnComplete: true,
          removeOnFail: true,
        },
      );
    } catch {
      this.pendingSweepNeeded = true;
      this.logger.warn(
        `Could not enqueue buff request ${id}; it remains pending`,
      );
    }
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  requestPendingSweep(): void {
    this.pendingSweepNeeded = true;
  }

  // Chỉ quét DB khi khởi động, khi có lần đưa vào hàng đợi thất bại và mỗi
  // ngày một lần. Quét mỗi 30 giây giữ Neon thức 24/7.
  @Cron('*/30 * * * * *', { waitForCompletion: true })
  async enqueuePendingRequests(): Promise<void> {
    if (!this.pendingSweepNeeded) return;
    this.pendingSweepNeeded = false;
    const pending = await this.requestRepo.find({
      select: { id: true },
      where: {
        status: RequestStatus.PENDING,
        externalSubmission: Not(IsNull()),
        externalOrderId: IsNull(),
      },
      order: { joinedAt: 'ASC' },
      take: 50,
    });
    await Promise.all(pending.map(({ id }) => this.enqueueRequest(id)));
  }

  async listMyRequests(accountId: string): Promise<MyRequestView[]> {
    const participants = await this.requestRepo.find({
      where: { accountId },
      relations: { campaign: true },
      order: { joinedAt: 'DESC' },
      take: 50,
    });

    return participants.map((request) => ({
      ...this.toRequestView(request),
      campaign: request.campaign
        ? {
            id: request.campaign.id,
            name: request.campaign.name,
            slug: request.campaign.slug,
          }
        : null,
    }));
  }

  async cancelRequest(
    requestId: string,
    accountId: string,
  ): Promise<RequestView> {
    // Update có điều kiện để không hủy đè lên một yêu cầu vừa được xử lý.
    const result = await this.requestRepo.update(
      { id: requestId, accountId, status: RequestStatus.PENDING },
      { status: RequestStatus.CANCELLED, cancelledAt: new Date() },
    );

    const request = await this.requestRepo.findOne({
      where: { id: requestId, accountId },
    });
    if (!request) {
      throw new NotFoundException(`Request with ID "${requestId}" not found`);
    }
    if (!result.affected) {
      throw new ConflictException({
        success: false,
        data: null,
        message: 'Chỉ hủy được yêu cầu đang chờ xử lý.',
        errorCode: 'REQUEST_NOT_CANCELLABLE',
      });
    }

    return this.toRequestView(request);
  }

  async updateRequestStatus(
    requestId: string,
    adminId: string,
    dto: UpdateRequestStatusDto,
  ): Promise<AdminRequestView> {
    const request = await this.requestRepo.findOne({
      where: { id: requestId },
    });
    if (!request) {
      throw new NotFoundException(`Request with ID "${requestId}" not found`);
    }

    const allowed = ADMIN_STATUS_TRANSITIONS[request.status] ?? [];
    if (!allowed.includes(dto.status)) {
      throw this.statusNotAllowed(request.status, dto.status);
    }

    const reconcilesProviderOrder =
      request.status === RequestStatus.CHECKING &&
      !request.externalOrderId &&
      dto.status === RequestStatus.PROCESSING;
    const externalOrderId = dto.externalOrderId;
    if (reconcilesProviderOrder) {
      if (
        !externalOrderId ||
        !/^[1-9]\d*$/.test(externalOrderId) ||
        !Number.isSafeInteger(Number(externalOrderId))
      ) {
        throw new BadRequestException(
          'A valid provider order ID is required to reconcile this request',
        );
      }
    } else if (externalOrderId != null) {
      throw new BadRequestException(
        'Provider order ID is only accepted for reconciliation',
      );
    }

    const entry: StatusHistoryEntry = {
      from: request.status,
      to: dto.status,
      at: new Date().toISOString(),
      by: adminId,
      ...(dto.note ? { note: dto.note } : {}),
    };
    const metadata = {
      ...(request.metadata ?? {}),
      statusHistory: [...this.statusHistory(request), entry],
    };

    // Cập nhật có điều kiện: nếu khách vừa hủy hoặc admin khác vừa đổi
    // trạng thái thì không ghi đè.
    const changes = {
      status: dto.status,
      metadata,
      ...(reconcilesProviderOrder ? { externalOrderId } : {}),
    };
    const result = await this.requestRepo
      .update(
        {
          id: requestId,
          status: request.status,
          externalOrderId: request.externalOrderId ?? IsNull(),
        },
        changes,
      )
      .catch((error: unknown) => {
        if (this.isUniqueViolation(error)) {
          throw new ConflictException('Provider order ID is already in use');
        }
        throw error;
      });
    if (!result.affected) {
      const latest = await this.requestRepo.findOneOrFail({
        where: { id: requestId },
      });
      throw this.statusNotAllowed(latest.status, dto.status);
    }

    return this.toAdminRequestView({
      ...request,
      ...changes,
    });
  }

  private statusNotAllowed(
    from: RequestStatus,
    to: RequestStatus,
  ): ConflictException {
    return new ConflictException({
      success: false,
      data: null,
      message: `Không thể chuyển yêu cầu từ ${from} sang ${to}.`,
      errorCode: 'REQUEST_STATUS_TRANSITION_NOT_ALLOWED',
    });
  }

  private statusHistory(request: BuffRequest): StatusHistoryEntry[] {
    const history: unknown = request.metadata?.statusHistory;
    return Array.isArray(history) ? (history as StatusHistoryEntry[]) : [];
  }

  async getCampaignParticipants(
    campaignId: string,
  ): Promise<CampaignRequestView[]> {
    await this.findById(campaignId);

    const participants = await this.requestRepo.find({
      where: { campaignId },
      relations: { account: true },
      order: { joinedAt: 'DESC' },
    });

    // Không trả nguyên entity Account (có passwordHash).
    return participants.map((request) => ({
      ...this.toAdminRequestView(request),
      account: request.account
        ? {
            id: request.account.id,
            email: request.account.email,
            name: request.account.name,
          }
        : null,
    }));
  }

  async getCampaignProgress(campaignId: string): Promise<{
    campaignId: string;
    participantCount: number;
    totalQuantity: number;
  }> {
    await this.findOnePublished({ id: campaignId });

    const active = { campaignId, status: Not(RequestStatus.CANCELLED) };
    const participantCount = await this.requestRepo.count({
      where: active,
    });
    const totalQuantity = await this.requestRepo.sum(
      'requestedQuantity',
      active,
    );

    return {
      campaignId,
      participantCount,
      totalQuantity: totalQuantity ?? 0,
    };
  }

  private async assertTargetNotOpen(
    campaignId: string,
    targetAccountHash: string,
  ): Promise<void> {
    const open = await this.requestRepo.findOne({
      where: {
        campaignId,
        targetAccountHash,
        status: In(OPEN_REQUEST_STATUSES),
      },
    });
    if (open) {
      throw this.targetAlreadyOpen();
    }
  }

  private targetAlreadyOpen(): ConflictException {
    return new ConflictException({
      success: false,
      data: null,
      message: 'Liên kết này đang có một yêu cầu chưa hoàn tất.',
      errorCode: 'INVITE_CODE_ALREADY_PENDING',
    });
  }

  private isUniqueViolation(error: unknown): boolean {
    const candidate = error as {
      code?: string;
      driverError?: { code?: string };
    };
    return (
      candidate?.code === '23505' || candidate?.driverError?.code === '23505'
    );
  }

  toRequestView(request: BuffRequest): RequestView {
    const code = this.cryptoService.decryptJson<string>(
      request.encryptedTarget,
    );
    return {
      id: request.id,
      campaignId: request.campaignId,
      targetMasked: `••••${code.length > 4 ? code.slice(-4) : ''}`,
      requestedQuantity: request.requestedQuantity,
      completedQuantity: request.completedQuantity,
      failedQuantity: request.failedQuantity,
      status: request.status,
      unitPrice: request.unitPrice,
      currency: request.currency,
      joinedAt: request.joinedAt,
      cancelledAt: request.cancelledAt ?? null,
    };
  }

  private toAdminRequestView(request: BuffRequest): AdminRequestView {
    return {
      ...this.toRequestView(request),
      accountId: request.accountId,
      orderId: request.orderId ?? null,
      statusHistory: this.statusHistory(request),
    };
  }

  private assertTransition(
    campaign: BuffCampaign,
    action: LifecycleAction,
  ): void {
    if (!ALLOWED_FROM[action].includes(campaign.status)) {
      throw new BadRequestException(
        `Cannot ${action} a campaign in status ${campaign.status}`,
      );
    }
  }

  async activateCampaign(id: string): Promise<BuffCampaign> {
    const campaign = await this.findById(id);
    this.assertTransition(campaign, 'activate');
    const now = new Date();

    if (now < campaign.startTime) {
      campaign.status = CampaignStatus.UPCOMING;
    } else if (now >= campaign.startTime && now <= campaign.endTime) {
      campaign.status = CampaignStatus.ACTIVE;
    } else {
      throw new BadRequestException(
        'Cannot activate a campaign that has already ended',
      );
    }

    return this.campaignRepo.save(campaign);
  }

  async pauseCampaign(id: string): Promise<BuffCampaign> {
    const campaign = await this.findById(id);
    this.assertTransition(campaign, 'pause');
    campaign.status = CampaignStatus.PAUSED;
    return this.campaignRepo.save(campaign);
  }

  async endCampaign(id: string): Promise<BuffCampaign> {
    const campaign = await this.findById(id);
    this.assertTransition(campaign, 'end');
    campaign.status = CampaignStatus.ENDED;
    return this.campaignRepo.save(campaign);
  }

  async closeCampaign(id: string): Promise<BuffCampaign> {
    const campaign = await this.findById(id);
    this.assertTransition(campaign, 'close');
    campaign.status = CampaignStatus.CLOSED;
    return this.campaignRepo.save(campaign);
  }

  async deleteCampaign(id: string): Promise<void> {
    const campaign = await this.findById(id);
    await this.campaignRepo.softRemove(campaign);
  }

  async checkAndUpdateStatuses(): Promise<void> {
    const now = new Date();

    const upcomingCampaigns = await this.campaignRepo
      .createQueryBuilder('campaign')
      .where('campaign.status = :status', { status: CampaignStatus.UPCOMING })
      .andWhere('campaign.startTime <= :now', { now })
      .getMany();

    for (const campaign of upcomingCampaigns) {
      if (now <= campaign.endTime) {
        campaign.status = CampaignStatus.ACTIVE;
        await this.campaignRepo.save(campaign);
        this.logger.log(
          `Campaign "${campaign.name}" (${campaign.id}) activated`,
        );
      }
    }

    const activeCampaigns = await this.campaignRepo
      .createQueryBuilder('campaign')
      .where('campaign.status = :status', { status: CampaignStatus.ACTIVE })
      .andWhere('campaign.endTime < :now', { now })
      .getMany();

    for (const campaign of activeCampaigns) {
      campaign.status = CampaignStatus.ENDED;
      await this.campaignRepo.save(campaign);
      this.logger.log(`Campaign "${campaign.name}" (${campaign.id}) ended`);
    }
  }
}
