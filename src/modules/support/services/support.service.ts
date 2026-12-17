import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, FindOptionsWhere, Repository } from 'typeorm';
import { Account } from '../../identity/entities/account.entity';
import { OrderItem } from '../../commerce/entities/order-item.entity';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { AuditService } from '../../system/services/audit.service';
import {
  CreateTicketDto,
  CreateTicketMessageDto,
  CreateWarrantyClaimDto,
  QueryTicketMessagesDto,
  QueryTicketsDto,
  QueryWarrantyClaimsDto,
  UpdateTicketStatusDto,
  UpdateWarrantyClaimDto,
} from '../dto/support.dto';
import { SupportMessage } from '../entities/support-message.entity';
import { SupportTicket } from '../entities/support-ticket.entity';
import { WarrantyClaim } from '../entities/warranty-claim.entity';
import { SupportMessageSenderType } from '../enums/support-message-sender-type.enum';
import { SupportTicketStatus } from '../enums/support-ticket-status.enum';
import { WarrantyClaimStatus } from '../enums/warranty-claim-status.enum';

const ALLOWED_TICKET_TRANSITIONS: Record<
  SupportTicketStatus,
  SupportTicketStatus[]
> = {
  [SupportTicketStatus.OPEN]: [
    SupportTicketStatus.PENDING_ADMIN,
    SupportTicketStatus.PENDING_USER,
    SupportTicketStatus.RESOLVED,
    SupportTicketStatus.CLOSED,
  ],
  [SupportTicketStatus.PENDING_ADMIN]: [
    SupportTicketStatus.PENDING_USER,
    SupportTicketStatus.RESOLVED,
    SupportTicketStatus.CLOSED,
  ],
  [SupportTicketStatus.PENDING_USER]: [
    SupportTicketStatus.PENDING_ADMIN,
    SupportTicketStatus.RESOLVED,
    SupportTicketStatus.CLOSED,
  ],
  [SupportTicketStatus.RESOLVED]: [
    SupportTicketStatus.OPEN,
    SupportTicketStatus.PENDING_ADMIN,
    SupportTicketStatus.CLOSED,
  ],
  [SupportTicketStatus.CLOSED]: [SupportTicketStatus.OPEN],
};

@Injectable()
export class SupportService {
  constructor(
    @InjectRepository(SupportTicket)
    private readonly ticketRepository: Repository<SupportTicket>,
    @InjectRepository(SupportMessage)
    private readonly messageRepository: Repository<SupportMessage>,
    @InjectRepository(WarrantyClaim)
    private readonly claimRepository: Repository<WarrantyClaim>,
    private readonly auditService: AuditService,
    private readonly dataSource: DataSource,
  ) {}

  async listUserTickets(accountId: string, query: QueryTicketsDto) {
    return this.listTickets({ ...query, accountId });
  }

  async listAdminTickets(query: QueryTicketsDto) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const pageSize = query.pageSize && query.pageSize > 0 ? query.pageSize : 20;

    const qb = this.ticketRepository
      .createQueryBuilder('ticket')
      .leftJoin('ticket.account', 'account')
      .addSelect(['account.id', 'account.email', 'account.name']);

    if (query.accountId) {
      qb.andWhere('ticket.accountId = :accountId', {
        accountId: query.accountId,
      });
    }
    if (query.status) {
      qb.andWhere('ticket.status = :status', { status: query.status });
    }
    if (query.search) {
      const search = `%${query.search.trim()}%`;
      qb.andWhere(
        '(ticket.subject ILIKE :search OR account.email ILIKE :search OR account.name ILIKE :search OR CAST(ticket.id AS text) ILIKE :search)',
        { search },
      );
    }

    qb.orderBy('ticket.lastMessageAt', 'DESC', 'NULLS LAST')
      .addOrderBy('ticket.updatedAt', 'DESC')
      .skip((page - 1) * pageSize)
      .take(pageSize);

    const [items, total] = await qb.getManyAndCount();

    return {
      items: items.map((ticket) => this.serializeAdminTicket(ticket)),
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  private async listTickets(query: QueryTicketsDto) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const pageSize = query.pageSize && query.pageSize > 0 ? query.pageSize : 20;
    const where: FindOptionsWhere<SupportTicket> = {};
    if (query.accountId) where.accountId = query.accountId;
    if (query.status) where.status = query.status;

    const [items, total] = await this.ticketRepository.findAndCount({
      where,
      order: { updatedAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async createTicket(accountId: string, dto: CreateTicketDto) {
    const ticket = await this.dataSource.transaction(async (manager) => {
      const now = new Date();
      const savedTicket = await manager.save(
        SupportTicket,
        manager.create(SupportTicket, {
          accountId,
          subject: dto.subject,
          status: SupportTicketStatus.OPEN,
          lastMessageAt: now,
          metadata: dto.metadata || null,
        }),
      );

      await manager.save(
        SupportMessage,
        manager.create(SupportMessage, {
          ticketId: savedTicket.id,
          senderAccountId: accountId,
          senderType: SupportMessageSenderType.USER,
          body: dto.message,
        }),
      );

      return savedTicket;
    });

    return { ticket: { id: ticket.id } };
  }

  async getUserTicket(accountId: string, ticketId: string) {
    const ticket = await this.assertTicketOwner(accountId, ticketId);
    return { ticket };
  }

  async getAdminTicket(ticketId: string) {
    const ticket = await this.ticketRepository
      .createQueryBuilder('ticket')
      .leftJoin('ticket.account', 'account')
      .addSelect(['account.id', 'account.email', 'account.name'])
      .leftJoinAndSelect('ticket.messages', 'messages')
      .where('ticket.id = :ticketId', { ticketId })
      .orderBy('messages.createdAt', 'ASC')
      .getOne();
    if (!ticket) {
      throw this.notFound('Ticket not found.');
    }
    const sortedMessages = Array.isArray(ticket.messages)
      ? [...ticket.messages].sort(
          (a, b) =>
            new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
        )
      : [];
    return {
      ticket: {
        ...this.serializeAdminTicket(ticket),
        messages: sortedMessages,
      },
    };
  }

  async pollTicketMessages(
    accountId: string,
    ticketId: string,
    query: QueryTicketMessagesDto,
  ) {
    await this.assertTicketOwner(accountId, ticketId);
    const page = query.page && query.page > 0 ? query.page : 1;
    const pageSize = query.pageSize && query.pageSize > 0 ? query.pageSize : 20;

    const qb = this.messageRepository
      .createQueryBuilder('msg')
      .where('msg.ticketId = :ticketId', { ticketId })
      .orderBy('msg.createdAt', 'ASC');

    if (query.afterId) {
      const anchor = await this.messageRepository.findOne({
        where: { id: query.afterId, ticketId },
      });
      if (!anchor) {
        throw new BadRequestException({
          success: false,
          data: null,
          message: 'Invalid afterId cursor.',
          errorCode: 'VALIDATION_ERROR',
        });
      }
      qb.andWhere('msg.createdAt > :afterCreatedAt', {
        afterCreatedAt: anchor.createdAt,
      });
    }

    const [items, total] = await qb
      .skip((page - 1) * pageSize)
      .take(pageSize)
      .getManyAndCount();

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async addUserMessage(
    accountId: string,
    ticketId: string,
    dto: CreateTicketMessageDto,
  ) {
    const message = await this.dataSource.transaction(async (manager) => {
      const ticket = await manager.findOne(SupportTicket, {
        where: { id: ticketId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!ticket) {
        throw this.notFound('Ticket not found.');
      }
      if (ticket.accountId !== accountId) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: 'Access denied.',
          errorCode: 'FORBIDDEN',
        });
      }
      if (ticket.status === SupportTicketStatus.CLOSED) {
        throw new ConflictException({
          success: false,
          data: null,
          message: 'Ticket is closed.',
          errorCode: 'CONFLICT',
        });
      }

      const savedMsg = await manager.save(
        SupportMessage,
        manager.create(SupportMessage, {
          ticketId: ticket.id,
          senderAccountId: accountId,
          senderType: SupportMessageSenderType.USER,
          body: dto.body,
          attachments: dto.attachments || null,
        }),
      );

      ticket.status = SupportTicketStatus.PENDING_ADMIN;
      ticket.lastMessageAt = new Date();
      await manager.save(SupportTicket, ticket);

      return savedMsg;
    });

    return { message: { id: message.id } };
  }

  async replyTicket(
    adminAccountId: string,
    ticketId: string,
    dto: CreateTicketMessageDto,
    ipAddress?: string | null,
  ) {
    const message = await this.dataSource.transaction(async (manager) => {
      const ticket = await manager.findOne(SupportTicket, {
        where: { id: ticketId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!ticket) {
        throw this.notFound('Ticket not found.');
      }
      if (ticket.status === SupportTicketStatus.CLOSED) {
        throw new ConflictException({
          success: false,
          data: null,
          message: 'Ticket is closed.',
          errorCode: 'CONFLICT',
        });
      }

      const savedMsg = await manager.save(
        SupportMessage,
        manager.create(SupportMessage, {
          ticketId: ticket.id,
          senderAccountId: adminAccountId,
          senderType: SupportMessageSenderType.ADMIN,
          body: dto.body,
          attachments: dto.attachments || null,
        }),
      );

      ticket.status = SupportTicketStatus.PENDING_USER;
      ticket.lastMessageAt = new Date();
      await manager.save(SupportTicket, ticket);

      await this.auditService.log({
        adminAccountId,
        action: 'SUPPORT_TICKET_REPLIED',
        targetType: 'SUPPORT_TICKET',
        targetId: ticket.id,
        metadata: { messageId: savedMsg.id },
        ipAddress,
        manager,
      });

      return savedMsg;
    });

    return { message: { id: message.id } };
  }

  async updateTicketStatus(
    adminAccountId: string,
    ticketId: string,
    dto: UpdateTicketStatusDto,
    ipAddress?: string | null,
  ) {
    const updated = await this.dataSource.transaction(async (manager) => {
      const ticket = await manager.findOne(SupportTicket, {
        where: { id: ticketId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!ticket) {
        throw this.notFound('Ticket not found.');
      }

      if (ticket.status !== dto.status) {
        const allowed = ALLOWED_TICKET_TRANSITIONS[ticket.status] || [];
        if (!allowed.includes(dto.status)) {
          throw new ConflictException({
            success: false,
            data: null,
            message: `Cannot transition ticket from ${ticket.status} to ${dto.status}.`,
            errorCode: 'CONFLICT',
          });
        }
      }

      const previousStatus = ticket.status;
      ticket.status = dto.status;
      const saved = await manager.save(SupportTicket, ticket);

      await this.auditService.log({
        adminAccountId,
        action: 'SUPPORT_TICKET_STATUS_UPDATED',
        targetType: 'SUPPORT_TICKET',
        targetId: saved.id,
        metadata: {
          previousStatus,
          status: dto.status,
          ...(dto.reason ? { reason: dto.reason } : {}),
        },
        ipAddress,
        manager,
      });

      return saved;
    });

    return { ticket: { id: updated.id, status: updated.status } };
  }

  async listUserWarrantyClaims(
    accountId: string,
    query: QueryWarrantyClaimsDto,
  ) {
    return this.listWarrantyClaims({ ...query, accountId });
  }

  async listAdminWarrantyClaims(query: QueryWarrantyClaimsDto) {
    return this.listWarrantyClaims(query);
  }

  private async listWarrantyClaims(query: QueryWarrantyClaimsDto) {
    const page = query.page && query.page > 0 ? query.page : 1;
    const pageSize = query.pageSize && query.pageSize > 0 ? query.pageSize : 20;
    const where: FindOptionsWhere<WarrantyClaim> = {};
    if (query.accountId) where.accountId = query.accountId;
    if (query.status) where.status = query.status;

    const [items, total] = await this.claimRepository.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    });

    return {
      items,
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  async getUserWarrantyClaim(accountId: string, claimId: string) {
    const claim = await this.claimRepository.findOne({
      where: { id: claimId },
    });
    if (!claim) {
      throw this.notFound('Warranty claim not found.');
    }
    if (claim.accountId !== accountId) {
      throw new ForbiddenException({
        success: false,
        data: null,
        message: 'Access denied.',
        errorCode: 'FORBIDDEN',
      });
    }
    return { warrantyClaim: claim };
  }

  async getAdminWarrantyClaim(claimId: string) {
    const claim = await this.claimRepository.findOne({
      where: { id: claimId },
    });
    if (!claim) {
      throw this.notFound('Warranty claim not found.');
    }
    return { warrantyClaim: claim };
  }

  async createWarrantyClaim(accountId: string, dto: CreateWarrantyClaimDto) {
    const claim = await this.dataSource.transaction(async (manager) => {
      const orderItem = await manager.findOne(OrderItem, {
        where: { id: dto.orderItemId },
        relations: { order: true },
      });
      if (!orderItem || !orderItem.order) {
        throw this.notFound('Order item not found.');
      }
      if (orderItem.order.accountId !== accountId) {
        throw new ForbiddenException({
          success: false,
          data: null,
          message: 'Order item does not belong to current account.',
          errorCode: 'FORBIDDEN',
        });
      }

      const inventoryItem = await manager.findOne(InventoryItem, {
        where: { id: dto.inventoryItemId },
      });
      if (!inventoryItem) {
        throw this.notFound('Inventory item not found.');
      }
      if (inventoryItem.orderItemId !== orderItem.id) {
        throw new BadRequestException({
          success: false,
          data: null,
          message: 'Inventory item does not match order item.',
          errorCode: 'VALIDATION_ERROR',
        });
      }

      if (
        orderItem.warrantyExpiresAt &&
        Date.now() > orderItem.warrantyExpiresAt.getTime()
      ) {
        throw new ConflictException({
          success: false,
          data: null,
          message: 'Warranty period has expired.',
          errorCode: 'WARRANTY_EXPIRED',
        });
      }

      const existingActive = await manager.findOne(WarrantyClaim, {
        where: [
          {
            originalInventoryItemId: dto.inventoryItemId,
            status: WarrantyClaimStatus.REQUESTED,
          },
          {
            originalInventoryItemId: dto.inventoryItemId,
            status: WarrantyClaimStatus.APPROVED,
          },
        ],
      });
      if (existingActive) {
        throw new ConflictException({
          success: false,
          data: null,
          message: 'An active warranty claim already exists for this item.',
          errorCode: 'CONFLICT',
        });
      }

      return manager.save(
        WarrantyClaim,
        manager.create(WarrantyClaim, {
          accountId,
          orderItemId: dto.orderItemId,
          originalInventoryItemId: dto.inventoryItemId,
          status: WarrantyClaimStatus.REQUESTED,
          reason: dto.reason,
        }),
      );
    });

    return { warrantyClaim: { id: claim.id } };
  }

  async resolveWarrantyClaim(
    adminAccountId: string,
    claimId: string,
    dto: UpdateWarrantyClaimDto,
    ipAddress?: string | null,
  ) {
    const updated = await this.dataSource.transaction(async (manager) => {
      const claim = await manager.findOne(WarrantyClaim, {
        where: { id: claimId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!claim) {
        throw this.notFound('Warranty claim not found.');
      }

      if (
        claim.status === WarrantyClaimStatus.FULFILLED ||
        claim.status === WarrantyClaimStatus.REJECTED ||
        claim.status === WarrantyClaimStatus.CANCELLED
      ) {
        throw new ConflictException({
          success: false,
          data: null,
          message: `Warranty claim is already finalized (${claim.status}).`,
          errorCode: 'CONFLICT',
        });
      }

      if (dto.status === WarrantyClaimStatus.FULFILLED) {
        if (!dto.replacementInventoryItemId) {
          throw new BadRequestException({
            success: false,
            data: null,
            message:
              'replacementInventoryItemId is required when fulfilling a warranty claim.',
            errorCode: 'VALIDATION_ERROR',
          });
        }

        const replacement = await manager.findOne(InventoryItem, {
          where: { id: dto.replacementInventoryItemId },
          lock: { mode: 'pessimistic_write' },
        });
        if (!replacement) {
          throw this.notFound('Replacement inventory item not found.');
        }
        if (replacement.status !== InventoryItemStatus.AVAILABLE) {
          throw new ConflictException({
            success: false,
            data: null,
            message: 'Replacement inventory item is not AVAILABLE.',
            errorCode: 'CONFLICT',
          });
        }

        const orderItem = await manager.findOne(OrderItem, {
          where: { id: claim.orderItemId },
        });
        if (!orderItem) {
          throw this.notFound('Order item not found.');
        }
        if (replacement.productId !== orderItem.productId) {
          throw new ConflictException({
            success: false,
            data: null,
            message:
              'Replacement inventory item must belong to the same Kho as the ordered product.',
            errorCode: 'CONFLICT',
          });
        }

        replacement.status = InventoryItemStatus.SOLD;
        replacement.orderItemId = claim.orderItemId;
        await manager.save(InventoryItem, replacement);
        claim.replacementInventoryItemId = replacement.id;
      }

      claim.status = dto.status;
      if (dto.reason !== undefined) {
        claim.adminNote = dto.reason;
      }
      if (
        dto.status === WarrantyClaimStatus.FULFILLED ||
        dto.status === WarrantyClaimStatus.REJECTED
      ) {
        claim.resolvedAt = new Date();
      }

      const saved = await manager.save(WarrantyClaim, claim);

      await this.auditService.log({
        adminAccountId,
        action: `WARRANTY_CLAIM_${dto.status}`,
        targetType: 'WARRANTY_CLAIM',
        targetId: saved.id,
        metadata: {
          status: dto.status,
          replacementInventoryItemId: saved.replacementInventoryItemId ?? null,
          reason: dto.reason ?? null,
        },
        ipAddress,
        manager,
      });

      return saved;
    });

    return { warrantyClaim: { id: updated.id, status: updated.status } };
  }

  private async assertTicketOwner(accountId: string, ticketId: string) {
    const ticket = await this.ticketRepository.findOne({
      where: { id: ticketId },
    });
    if (!ticket) {
      throw this.notFound('Ticket not found.');
    }
    if (ticket.accountId !== accountId) {
      throw new ForbiddenException({
        success: false,
        data: null,
        message: 'Access denied.',
        errorCode: 'FORBIDDEN',
      });
    }
    return ticket;
  }

  private serializeAccountSummary(account?: Account | null) {
    if (!account) {
      return null;
    }
    return {
      id: account.id,
      email: account.email,
      displayName: account.name ?? null,
    };
  }

  private serializeAdminTicket(ticket: SupportTicket) {
    const { account, ...rest } = ticket;
    return {
      ...rest,
      account: this.serializeAccountSummary(account),
    };
  }

  private notFound(message: string) {
    return new NotFoundException({
      success: false,
      data: null,
      message,
      errorCode: 'NOT_FOUND',
    });
  }
}
