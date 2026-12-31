import { PostgresThrottlerStorage } from './postgres-throttler.storage';

describe('PostgresThrottlerStorage', () => {
  const query = jest.fn();
  let storage: PostgresThrottlerStorage;

  beforeEach(() => {
    query.mockReset();
    storage = new PostgresThrottlerStorage({ query } as never);
  });

  it.each([
    [10, false, 0],
    [11, true, 42],
  ])('with %i of 10 hits, blocked is %s', async (hits, isBlocked, wait) => {
    query.mockResolvedValue([{ hits, seconds: 42 }]);

    await expect(storage.increment('key', 60_000, 10)).resolves.toEqual({
      totalHits: hits,
      timeToExpire: 42,
      isBlocked,
      timeToBlockExpire: wait,
    });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('refuses a blocked key without the database until the window ends', async () => {
    jest.useFakeTimers();
    query.mockResolvedValue([{ hits: 11, seconds: 42 }]);
    await storage.increment('blocked', 60_000, 10);

    jest.advanceTimersByTime(40_000);
    await expect(storage.increment('blocked', 60_000, 10)).resolves.toEqual({
      totalHits: 11,
      timeToExpire: 2,
      isBlocked: true,
      timeToBlockExpire: 2,
    });
    expect(query).toHaveBeenCalledTimes(1);

    jest.advanceTimersByTime(2_000);
    await storage.increment('blocked', 60_000, 10);
    expect(query).toHaveBeenCalledTimes(2);
    jest.useRealTimers();
  });

  it('removes expired records when a new window starts', async () => {
    query.mockResolvedValue([{ hits: 1, seconds: 60 }]);

    await storage.increment('key', 60_000, 10);

    expect(query.mock.calls[1][0]).toContain('DELETE FROM rate_limits');
  });
});
