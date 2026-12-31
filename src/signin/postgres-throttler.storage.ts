import { ThrottlerStorage } from '@nestjs/throttler';
import { PostgresService } from 'src/postgres/postgres.service';

/** Conta as tentativas no banco, para que o limite valha para todas as replicas juntas. */
export class PostgresThrottlerStorage implements ThrottlerStorage {
  /** Chaves ja bloqueadas e ate quando: recusadas sem ocupar conexoes do banco. */
  private readonly blockedUntil = new Map<string, number>();

  constructor(private readonly postgresService: PostgresService) {}

  /** Janela fixa: ao passar do limite, bloqueia ate a janela terminar. */
  async increment(key: string, ttl: number, limit: number) {
    const remainingMs = (this.blockedUntil.get(key) ?? 0) - Date.now();
    if (remainingMs > 0) {
      return this.toRecord(limit + 1, Math.ceil(remainingMs / 1000), limit);
    }

    const [{ hits, seconds }] = await this.postgresService.query<{
      hits: number;
      seconds: number;
    }>(
      `INSERT INTO rate_limits AS r (key, hits, expires_at)
       VALUES ($1, 1, now() + $2 * interval '1 millisecond')
       ON CONFLICT (key) DO UPDATE SET
         hits = CASE WHEN r.expires_at <= now() THEN 1 ELSE r.hits + 1 END,
         expires_at = CASE WHEN r.expires_at <= now() THEN excluded.expires_at ELSE r.expires_at END
       RETURNING hits, ceil(extract(epoch FROM expires_at - now()))::int AS seconds`,
      [key, ttl],
    );
    if (hits === 1) {
      await this.removeExpired();
    }

    if (hits > limit) {
      this.rememberBlocked(key, seconds);
    }
    return this.toRecord(hits, seconds, limit);
  }

  private rememberBlocked(key: string, seconds: number) {
    const now = Date.now();
    for (const [blockedKey, until] of this.blockedUntil) {
      if (until <= now) {
        this.blockedUntil.delete(blockedKey);
      }
    }
    this.blockedUntil.set(key, now + seconds * 1000);
  }

  private toRecord(hits: number, seconds: number, limit: number) {
    const isBlocked = hits > limit;
    return {
      totalHits: hits,
      timeToExpire: seconds,
      isBlocked,
      timeToBlockExpire: isBlocked ? seconds : 0,
    };
  }

  /** Aos poucos e sem esperar por linhas em uso, para nao atrasar o login. */
  private async removeExpired() {
    await this.postgresService.query(
      `DELETE FROM rate_limits WHERE key = ANY (ARRAY(
         SELECT key FROM rate_limits WHERE expires_at <= now()
         LIMIT 100 FOR UPDATE SKIP LOCKED
       ))`,
    );
  }
}
