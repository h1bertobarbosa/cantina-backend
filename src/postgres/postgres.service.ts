import { Injectable, Inject, OnApplicationShutdown } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';

@Injectable()
export class PostgresService implements OnApplicationShutdown {
  constructor(@Inject('PG_POOL') private readonly pool: Pool) {}

  async query<T = unknown>(
    queryText: string,
    params?: unknown[],
  ): Promise<T[]> {
    const client = await this.pool.connect();
    try {
      const res = await client.query(queryText, params);
      return res.rows;
    } finally {
      client.release();
    }
  }

  async getClient() {
    return this.pool.connect();
  }

  async withTransaction<T>(
    operation: (client: PoolClient) => Promise<T>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await operation(client);
      await client.query('COMMIT');
      client.release();
      return result;
    } catch (error) {
      // Se nem o ROLLBACK funcionar, a conexao e descartada do pool
      const rollbackError = await client.query('ROLLBACK').then(
        () => undefined,
        (failure: Error) => failure,
      );
      client.release(rollbackError);
      throw error;
    }
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }
}
