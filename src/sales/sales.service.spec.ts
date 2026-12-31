import { Test, TestingModule } from '@nestjs/testing';
import { SalesService } from './sales.service';
import { LOGGER } from 'src/logger/logger.const';
import { PostgresService } from 'src/postgres/postgres.service';

describe('SalesService', () => {
  const logger = { log: jest.fn() };
  let service: SalesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SalesService,
        { provide: PostgresService, useValue: { query: jest.fn() } },
        { provide: LOGGER, useValue: logger },
      ],
    }).compile();

    service = module.get<SalesService>(SalesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it.each(['DEBIT', 'CREDIT'])(
    'preserves ledger-linked %s sales and requires invoice reversal',
    async (type) => {
      const pg = {
        query: jest
          .fn()
          .mockResolvedValueOnce([{ id: 'sale', account_id: 'account' }])
          .mockResolvedValueOnce([{ id: 'item', billing_id: 'billing', type }]),
      };
      const service = new SalesService(pg as never, logger as never);
      await expect(
        service.remove({ id: 'sale', accountId: 'account' }),
      ).rejects.toMatchObject({
        status: 400,
        message: 'Use o estorno na fatura para corrigir uma venda vinculada.',
      });
      expect(
        pg.query.mock.calls.every(([sql]) => sql.trim().startsWith('SELECT')),
      ).toBe(true);
    },
  );

  it('keeps deleting paid sales that are not linked to a billing', async () => {
    const pg = {
      query: jest
        .fn()
        .mockResolvedValueOnce([{ id: 'sale', account_id: 'account' }])
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce([]),
    };
    await new SalesService(pg as never, logger as never).remove({
      id: 'sale',
      accountId: 'account',
    });
    expect(pg.query).toHaveBeenCalledWith(
      'DELETE FROM transactions WHERE id = $1',
      ['sale'],
    );
  });

  describe('billing link', () => {
    const linked = { id: 'a', account_id: 'account', billing_id: 'billing' };
    const unlinked = { id: 'b', account_id: 'account', billing_id: null };

    it('returns in the list which billing each sale is linked to', async () => {
      const pg = {
        query: jest
          .fn()
          .mockResolvedValueOnce([linked, unlinked])
          .mockResolvedValueOnce([{ count: '2' }]),
      };
      const { data } = await new SalesService(
        pg as never,
        logger as never,
      ).findAll({ accountId: 'account', page: 1, perPage: 10 } as never);

      expect(pg.query.mock.calls[0][0]).toContain('billing_items.billing_id');
      expect(data.map(({ id, billingId }) => ({ id, billingId }))).toEqual([
        { id: 'a', billingId: 'billing' },
        { id: 'b', billingId: null },
      ]);
    });

    it.each([
      [linked, 'billing'],
      [unlinked, null],
    ])('returns the billing link of a single sale', async (row, expected) => {
      const pg = { query: jest.fn().mockResolvedValueOnce([row]) };
      const sale = await new SalesService(pg as never, logger as never).findOne(
        { id: row.id, accountId: 'account' },
      );

      expect(pg.query.mock.calls[0][0]).toContain('billing_items.billing_id');
      expect(sale.billingId).toBe(expected);
    });
  });
});
