import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { DataSource, Repository } from 'typeorm';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { AuditService } from '../../system/services/audit.service';
import { QueryTicketsDto, UpdateTicketStatusDto } from '../dto/support.dto';
import { SupportMessage } from '../entities/support-message.entity';
import { SupportTicket } from '../entities/support-ticket.entity';
import { WarrantyClaim } from '../entities/warranty-claim.entity';
import { SupportMessageSenderType } from '../enums/support-message-sender-type.enum';
import { SupportTicketStatus } from '../enums/support-ticket-status.enum';
import { WarrantyClaimStatus } from '../enums/warranty-claim-status.enum';
import { SupportService } from './support.service';

describe('SupportService', () => {
  const createService = () => {
    const ticketQb = {
      leftJoin: jest.fn().mockReturnThis(),
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      getOne: jest.fn().mockResolvedValue(null),
    };
    const ticketRepo = {
      findAndCount: jest.fn(),
      findOne: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(ticketQb),
    };
    const qb = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    };
    const messageRepo = {
      findOne: jest.fn(),
      createQueryBuilder: jest.fn().mockReturnValue(qb),
    };
    const claimRepo = {
      findAndCount: jest.fn(),
      findOne: jest.fn(),
    };
    const auditService = {
      log: jest.fn().mockResolvedValue(undefined),
    };
    const manager = {
      findOne: jest.fn(),
      create: jest.fn((_e: unknown, data: unknown) => data),
      save: jest.fn((_e: unknown, data: Record<string, unknown>) => ({
        id: 'id-1',
        ...data,
      })),
    };
    const dataSource = {
      transaction: jest.fn((cb: (m: typeof manager) => Promise<unknown>) =>
        cb(manager),
      ),
    };

    const service = new SupportService(
      ticketRepo as unknown as Repository<SupportTicket>,
      messageRepo as unknown as Repository<SupportMessage>,
      claimRepo as unknown as Repository<WarrantyClaim>,
      auditService as unknown as AuditService,
      dataSource as unknown as DataSource,
    );

    return {
      service,
      ticketRepo,
      ticketQb,
      messageRepo,
      claimRepo,
      auditService,
      manager,
      qb,
    };
  };

  it('prevents user B from viewing or polling user A ticket', async () => {
    const { service, ticketRepo } = createService();
    ticketRepo.findOne.mockResolvedValue({
      id: 'ticket-1',
      accountId: 'user-A',
    });

    await expect(service.getUserTicket('user-B', 'ticket-1')).rejects.toThrow(
      ForbiddenException,
    );
    await expect(
      service.pollTicketMessages('user-B', 'ticket-1', {}),
    ).rejects.toThrow(ForbiddenException);
  });

  it('polls messages after afterId cursor when provided', async () => {
    const { service, ticketRepo, messageRepo, qb } = createService();
    ticketRepo.findOne.mockResolvedValue({
      id: 'ticket-1',
      accountId: 'user-A',
    });
    const anchorDate = new Date('2026-12-01T00:00:00Z');
    messageRepo.findOne.mockResolvedValue({
      id: 'msg-1',
      ticketId: 'ticket-1',
      createdAt: anchorDate,
    });

    await service.pollTicketMessages('user-A', 'ticket-1', {
      afterId: 'msg-1',
    });

    expect(qb.andWhere).toHaveBeenCalledWith(
      'msg.createdAt > :afterCreatedAt',
      {
        afterCreatedAt: anchorDate,
      },
    );
  });

  it('rejects expired warranty claims using the order item snapshot', async () => {
    const { service, manager } = createService();
    manager.findOne
      .mockResolvedValueOnce({
        id: 'oi-1',
        order: { accountId: 'user-A' },
        warrantyExpiresAt: new Date(Date.now() - 1000),
      })
      .mockResolvedValueOnce({ id: 'inv-1', orderItemId: 'oi-1' });

    await expect(
      service.createWarrantyClaim('user-A', {
        orderItemId: 'oi-1',
        inventoryItemId: 'inv-1',
        reason: 'Broken account',
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        errorCode: 'WARRANTY_EXPIRED',
      }) as unknown,
    });
  });

  it('rejects a warranty claim for an inventory item of another order item', async () => {
    const { service, manager } = createService();
    manager.findOne
      .mockResolvedValueOnce({
        id: 'oi-1',
        order: { accountId: 'user-A' },
        warrantyExpiresAt: null,
      })
      .mockResolvedValueOnce({ id: 'inv-1', orderItemId: 'oi-2' });

    await expect(
      service.createWarrantyClaim('user-A', {
        orderItemId: 'oi-1',
        inventoryItemId: 'inv-1',
        reason: 'Broken account',
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        errorCode: 'VALIDATION_ERROR',
      }) as unknown,
    });
  });

  it('accepts a warranty claim without expiry when the unit is linked', async () => {
    const { service, manager } = createService();
    manager.findOne
      .mockResolvedValueOnce({
        id: 'oi-1',
        order: { accountId: 'user-A' },
        warrantyExpiresAt: null,
      })
      .mockResolvedValueOnce({ id: 'inv-1', orderItemId: 'oi-1' })
      .mockResolvedValueOnce(null);

    await expect(
      service.createWarrantyClaim('user-A', {
        orderItemId: 'oi-1',
        inventoryItemId: 'inv-1',
        reason: 'Broken account',
      }),
    ).resolves.toEqual({ warrantyClaim: { id: 'id-1' } });
  });

  it('rejects fulfilling claim with non-AVAILABLE replacement inventory and assigns AVAILABLE item atomically', async () => {
    const { service, manager, auditService } = createService();

    // Non-available replacement
    manager.findOne
      .mockResolvedValueOnce({
        id: 'claim-1',
        orderItemId: 'oi-1',
        status: WarrantyClaimStatus.REQUESTED,
      })
      .mockResolvedValueOnce({
        id: 'rep-1',
        status: InventoryItemStatus.SOLD,
      });

    await expect(
      service.resolveWarrantyClaim('admin-1', 'claim-1', {
        status: WarrantyClaimStatus.FULFILLED,
        replacementInventoryItemId: 'rep-1',
      }),
    ).rejects.toThrow(ConflictException);

    // Available replacement
    const replacement = {
      id: 'rep-2',
      status: InventoryItemStatus.AVAILABLE,
      orderItemId: null,
      productId: 'prod-1',
    };
    const claim = {
      id: 'claim-1',
      orderItemId: 'oi-1',
      status: WarrantyClaimStatus.REQUESTED,
    };
    manager.findOne
      .mockResolvedValueOnce(claim)
      .mockResolvedValueOnce(replacement)
      .mockResolvedValueOnce({ id: 'oi-1', productId: 'prod-1' });

    const res = await service.resolveWarrantyClaim('admin-1', 'claim-1', {
      status: WarrantyClaimStatus.FULFILLED,
      replacementInventoryItemId: 'rep-2',
    });

    expect(res.warrantyClaim.status).toBe(WarrantyClaimStatus.FULFILLED);
    expect(replacement.status).toBe(InventoryItemStatus.SOLD);
    expect(replacement.orderItemId).toBe('oi-1');
    expect(manager.save).toHaveBeenCalledWith(InventoryItem, replacement);
    expect(auditService.log).toHaveBeenCalled();
  });

  it('rejects fulfilling claim with a replacement from a different Kho without state change', async () => {
    const { service, manager, auditService } = createService();
    const replacement = {
      id: 'rep-3',
      status: InventoryItemStatus.AVAILABLE,
      orderItemId: null,
      productId: 'prod-2',
    };
    manager.findOne
      .mockResolvedValueOnce({
        id: 'claim-1',
        orderItemId: 'oi-1',
        status: WarrantyClaimStatus.REQUESTED,
      })
      .mockResolvedValueOnce(replacement)
      .mockResolvedValueOnce({ id: 'oi-1', productId: 'prod-1' });

    await expect(
      service.resolveWarrantyClaim('admin-1', 'claim-1', {
        status: WarrantyClaimStatus.FULFILLED,
        replacementInventoryItemId: 'rep-3',
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        errorCode: 'CONFLICT',
      }) as unknown,
    });

    expect(replacement.status).toBe(InventoryItemStatus.AVAILABLE);
    expect(replacement.orderItemId).toBeNull();
    expect(manager.save).not.toHaveBeenCalled();
    expect(auditService.log).not.toHaveBeenCalled();
  });

  describe('Admin Tickets (T040-T041)', () => {
    it('trims QueryTicketsDto.search and UpdateTicketStatusDto.reason', async () => {
      const queryDto = plainToInstance(QueryTicketsDto, {
        search: '  don hang  ',
        status: SupportTicketStatus.OPEN,
      });
      const statusDto = plainToInstance(UpdateTicketStatusDto, {
        status: SupportTicketStatus.RESOLVED,
        reason: '  Da ho tro xong  ',
      });

      expect(await validate(queryDto)).toHaveLength(0);
      expect(await validate(statusDto)).toHaveLength(0);
      expect(queryDto.search).toBe('don hang');
      expect(statusDto.reason).toBe('Da ho tro xong');
    });

    it('listAdminTickets filters by search and returns safe account without passwordHash', async () => {
      const { service, ticketQb } = createService();
      ticketQb.getManyAndCount.mockResolvedValueOnce([
        [
          {
            id: 'ticket-1',
            accountId: 'acc-1',
            subject: 'Cần hỗ trợ',
            status: SupportTicketStatus.OPEN,
            lastMessageAt: new Date('2026-12-15T08:00:00Z'),
            metadata: null,
            createdAt: new Date('2026-12-15T08:00:00Z'),
            updatedAt: new Date('2026-12-15T08:00:00Z'),
            account: {
              id: 'acc-1',
              email: 'customer@example.com',
              name: 'Nguyễn Văn A',
              passwordHash: 'SECRET_HASH',
            },
          },
        ],
        1,
      ]);

      const res = await service.listAdminTickets({
        page: 1,
        pageSize: 20,
        status: SupportTicketStatus.OPEN,
        search: 'customer@example.com',
      });

      expect(ticketQb.leftJoin).toHaveBeenCalledWith(
        'ticket.account',
        'account',
      );
      expect(ticketQb.addSelect).toHaveBeenCalledWith([
        'account.id',
        'account.email',
        'account.name',
      ]);
      expect(ticketQb.andWhere).toHaveBeenCalledWith(
        'ticket.status = :status',
        { status: SupportTicketStatus.OPEN },
      );
      expect(ticketQb.andWhere).toHaveBeenCalledWith(
        '(ticket.subject ILIKE :search OR account.email ILIKE :search OR account.name ILIKE :search OR CAST(ticket.id AS text) ILIKE :search)',
        { search: '%customer@example.com%' },
      );
      expect(res.total).toBe(1);
      expect(res.items[0].account).toEqual({
        id: 'acc-1',
        email: 'customer@example.com',
        displayName: 'Nguyễn Văn A',
      });
      expect(res.items[0].account).not.toHaveProperty('passwordHash');
    });

    it('getAdminTicket returns safe account and messages sorted by createdAt ASC', async () => {
      const { service, ticketQb } = createService();
      ticketQb.getOne.mockResolvedValueOnce({
        id: 'ticket-1',
        accountId: 'acc-1',
        subject: 'Lỗi đăng nhập',
        status: SupportTicketStatus.PENDING_ADMIN,
        account: {
          id: 'acc-1',
          email: 'user@example.com',
          name: 'User One',
          passwordHash: 'SECRET_HASH',
        },
        messages: [
          {
            id: 'm2',
            body: 'Second',
            createdAt: new Date('2026-12-15T09:00:00Z'),
          },
          {
            id: 'm1',
            body: 'First',
            createdAt: new Date('2026-12-15T08:00:00Z'),
          },
        ],
      });

      const res = await service.getAdminTicket('ticket-1');

      expect(res.ticket.account).toEqual({
        id: 'acc-1',
        email: 'user@example.com',
        displayName: 'User One',
      });
      expect(res.ticket.account).not.toHaveProperty('passwordHash');
      expect(res.ticket.messages.map((m) => m.id)).toEqual(['m1', 'm2']);
    });

    it('getAdminTicket throws NotFoundException when ticket is missing', async () => {
      const { service, ticketQb } = createService();
      ticketQb.getOne.mockResolvedValueOnce(null);

      await expect(service.getAdminTicket('missing')).rejects.toThrow(
        NotFoundException,
      );
    });

    it('updateTicketStatus transitions valid status and records reason in audit log', async () => {
      const { service, manager, auditService } = createService();
      const ticket = {
        id: 'ticket-1',
        status: SupportTicketStatus.OPEN,
      };
      manager.findOne.mockResolvedValueOnce(ticket);

      const res = await service.updateTicketStatus(
        'admin-1',
        'ticket-1',
        { status: SupportTicketStatus.RESOLVED, reason: 'Đã xử lý xong' },
        '127.0.0.1',
      );

      expect(res.ticket).toEqual({
        id: 'ticket-1',
        status: SupportTicketStatus.RESOLVED,
      });
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          adminAccountId: 'admin-1',
          action: 'SUPPORT_TICKET_STATUS_UPDATED',
          targetId: 'ticket-1',
          metadata: {
            previousStatus: SupportTicketStatus.OPEN,
            status: SupportTicketStatus.RESOLVED,
            reason: 'Đã xử lý xong',
          },
          manager,
        }),
      );
    });

    it('updateTicketStatus rejects invalid transition with ConflictException', async () => {
      const { service, manager, auditService } = createService();
      manager.findOne.mockResolvedValueOnce({
        id: 'ticket-1',
        status: SupportTicketStatus.CLOSED,
      });

      await expect(
        service.updateTicketStatus('admin-1', 'ticket-1', {
          status: SupportTicketStatus.RESOLVED,
        }),
      ).rejects.toThrow(ConflictException);
      expect(manager.save).not.toHaveBeenCalled();
      expect(auditService.log).not.toHaveBeenCalled();
    });

    it('replyTicket saves admin reply, sets PENDING_USER, and logs audit', async () => {
      const { service, manager, auditService } = createService();
      const ticket = {
        id: 'ticket-1',
        status: SupportTicketStatus.OPEN,
        lastMessageAt: null as Date | null,
      };
      manager.findOne.mockResolvedValueOnce(ticket);

      const res = await service.replyTicket(
        'admin-1',
        'ticket-1',
        { body: 'Chào bạn, shop đã kiểm tra xong.' },
        '127.0.0.1',
      );

      expect(res).toEqual({ message: { id: 'id-1' } });
      expect(manager.create).toHaveBeenCalledWith(
        SupportMessage,
        expect.objectContaining({
          ticketId: 'ticket-1',
          senderAccountId: 'admin-1',
          senderType: SupportMessageSenderType.ADMIN,
          body: 'Chào bạn, shop đã kiểm tra xong.',
        }),
      );
      expect(ticket.status).toBe(SupportTicketStatus.PENDING_USER);
      expect(ticket.lastMessageAt).toBeInstanceOf(Date);
      expect(auditService.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'SUPPORT_TICKET_REPLIED',
          targetId: 'ticket-1',
          metadata: { messageId: 'id-1' },
          manager,
        }),
      );
    });

    it('replyTicket rejects CLOSED tickets with ConflictException', async () => {
      const { service, manager } = createService();
      manager.findOne.mockResolvedValueOnce({
        id: 'ticket-1',
        status: SupportTicketStatus.CLOSED,
      });

      await expect(
        service.replyTicket('admin-1', 'ticket-1', { body: 'Hi' }),
      ).rejects.toThrow(ConflictException);
    });
  });
});
