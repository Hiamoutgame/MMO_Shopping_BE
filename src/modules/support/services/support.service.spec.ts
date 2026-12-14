import { ConflictException, ForbiddenException } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { InventoryItem } from '../../inventory/entities/inventory-item.entity';
import { InventoryItemStatus } from '../../inventory/enums/inventory-item-status.enum';
import { AuditService } from '../../system/services/audit.service';
import { SupportMessage } from '../entities/support-message.entity';
import { SupportTicket } from '../entities/support-ticket.entity';
import { WarrantyClaim } from '../entities/warranty-claim.entity';
import { WarrantyClaimStatus } from '../enums/warranty-claim-status.enum';
import { SupportService } from './support.service';

describe('SupportService', () => {
  const createService = () => {
    const ticketRepo = {
      findAndCount: jest.fn(),
      findOne: jest.fn(),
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
    };
    const claim = {
      id: 'claim-1',
      orderItemId: 'oi-1',
      status: WarrantyClaimStatus.REQUESTED,
    };
    manager.findOne
      .mockResolvedValueOnce(claim)
      .mockResolvedValueOnce(replacement);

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
});
