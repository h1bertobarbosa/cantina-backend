import { PostgresService } from './postgres.service';

describe('PostgresService', () => {
  let client: { query: jest.Mock; release: jest.Mock };
  let pool: { connect: jest.Mock; end: jest.Mock };
  let service: PostgresService;

  beforeEach(() => {
    client = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
      release: jest.fn(),
    };
    pool = {
      connect: jest.fn().mockResolvedValue(client),
      end: jest.fn().mockResolvedValue(undefined),
    };
    service = new PostgresService(pool as never);
  });

  const statements = () => client.query.mock.calls.map(([sql]) => sql);

  it('commits and returns the operation result', async () => {
    const result = await service.withTransaction(async (connection) => {
      await connection.query('INSERT');
      return 'done';
    });

    expect(result).toBe('done');
    expect(statements()).toEqual(['BEGIN', 'INSERT', 'COMMIT']);
    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('rolls back and rethrows when the operation fails', async () => {
    const failure = new Error('failed');

    await expect(
      service.withTransaction(() => Promise.reject(failure)),
    ).rejects.toBe(failure);

    expect(statements()).toEqual(['BEGIN', 'ROLLBACK']);
    expect(client.release).toHaveBeenCalledTimes(1);
    expect(client.release).toHaveBeenCalledWith(undefined);
  });

  it('keeps the original error and discards the connection when the rollback fails', async () => {
    const failure = new Error('failed');
    const rollbackFailure = new Error('connection lost');
    client.query.mockImplementation((sql: string) =>
      sql === 'ROLLBACK'
        ? Promise.reject(rollbackFailure)
        : Promise.resolve({ rows: [] }),
    );

    await expect(
      service.withTransaction(() => Promise.reject(failure)),
    ).rejects.toBe(failure);

    expect(client.release).toHaveBeenCalledWith(rollbackFailure);
  });

  it('closes the pool on shutdown', async () => {
    await service.onApplicationShutdown();

    expect(pool.end).toHaveBeenCalledTimes(1);
  });
});
