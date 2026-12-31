import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  let service: DashboardService;
  let postgresService: { query: jest.Mock };

  beforeEach(() => {
    postgresService = {
      query: jest.fn(),
    };
    service = new DashboardService(postgresService as any);
  });

  const mockSummaryQueries = () => {
    postgresService.query
      .mockResolvedValueOnce([{ total: '2142.00' }])
      .mockResolvedValueOnce([{ total: '2142.00' }])
      .mockResolvedValueOnce([{ total: '22014.00' }])
      .mockResolvedValueOnce([{ total: '24065.00' }])
      .mockResolvedValueOnce([{ total: '1307' }])
      .mockResolvedValueOnce([{ total: '276' }])
      .mockResolvedValueOnce([{ total: '26' }]);
  };

  it('sums only unpaid billings for receivable totals', async () => {
    mockSummaryQueries();

    const summary = await service.getSummary({ accountId: 'account-1' });

    expect(summary).toEqual({
      totalReceivablePeriod: 2142,
      totalReceivableAllTime: 2142,
      totalReceivedPeriod: 22014,
      grossSalesPeriod: 24065,
      salesCountPeriod: 1307,
      clientsCount: 276,
      productsCount: 26,
    });
    expect(postgresService.query.mock.calls[0][0]).toContain(
      "AND billings.status IN ('OPEN', 'PARTIAL')",
    );
    expect(postgresService.query.mock.calls[1][0]).toContain(
      "AND status IN ('OPEN', 'PARTIAL')",
    );
  });

  it('passes selected date boundaries to period queries without changing the day', async () => {
    mockSummaryQueries();

    await service.getSummary({
      accountId: 'account-1',
      startDate: '2026-07-22',
      endDate: '2026-07-22',
    });

    expect(postgresService.query.mock.calls[0][1]).toEqual([
      'account-1',
      '2026-07-22 00:00:00',
      '2026-07-22 23:59:59',
    ]);
    expect(postgresService.query.mock.calls[2][1]).toEqual([
      'account-1',
      '2026-07-22 00:00:00',
      '2026-07-22 23:59:59',
    ]);
  });

  it('excludes both sides of reversal pairs in every period financial query', async () => {
    mockSummaryQueries();
    await service.getSummary({ accountId: 'account-1' });
    for (const index of [0, 2, 3, 4]) {
      const sql = postgresService.query.mock.calls[index][0];
      expect(sql).toContain('billing_items.reversal_of_item_id IS NULL');
      expect(sql).toContain(
        'NOT EXISTS (SELECT 1 FROM billing_items reversals WHERE reversals.reversal_of_item_id = billing_items.id)',
      );
    }
  });

  it('sums the sale amount once and ignores payments and reversals in total sales', async () => {
    postgresService.query.mockResolvedValue([{ total: '12.00' }]);

    await expect(
      service.getTotalSales({
        accountId: 'account-1',
        paymentMethod: 'PIX',
        startDate: '2026-07-22',
      }),
    ).resolves.toEqual({ total: 12 });

    const [sql, params] = postgresService.query.mock.calls[0];
    expect(sql).not.toContain('quantity');
    expect(sql).toContain('transactions.product_id IS NOT NULL');
    expect(sql).toContain('billing_items.reversal_of_item_id IS NULL');
    expect(params).toEqual(['account-1', 'PIX', '2026-07-22 00:00:00']);
  });
});
