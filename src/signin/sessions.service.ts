import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import {
  GUID_PROVIDER,
  GuidProvider,
} from 'src/libs/src/guid/contract/guid-provider.interface';
import { PostgresService } from 'src/postgres/postgres.service';
import { UsersTable } from 'src/users/ports/users-table.interface';
import { SESSION_DURATION_MS } from './refresh-token-cookie';

/** Duas abas podem renovar juntas com o mesmo token; depois disso, o reuso indica roubo. */
const REUSE_TOLERANCE_MS = 10_000;

export interface SessionTokens {
  accessToken: string;
  /** Ausente quando outra aba acabou de renovar: o navegador ja tem o token novo. */
  refreshToken?: string;
}

interface SessionRow extends UsersTable {
  token_hash: string;
  previous_token_hash: string | null;
  rotated_at: Date;
  expires_at: Date;
}

const hashOf = (secret: string) =>
  createHash('sha256').update(secret).digest('hex');
const newSecret = () => randomBytes(32).toString('hex');
const expiration = () => new Date(Date.now() + SESSION_DURATION_MS);

@Injectable()
export class SessionsService {
  constructor(
    private readonly postgresService: PostgresService,
    private readonly jwtService: JwtService,
    @Inject(GUID_PROVIDER)
    private readonly guidProvider: GuidProvider,
  ) {}

  async open(user: UsersTable): Promise<SessionTokens> {
    const sessionId = this.guidProvider.generate();
    const secret = newSecret();

    await this.postgresService.query(
      'DELETE FROM user_sessions WHERE user_id = $1 AND expires_at <= $2',
      [user.id, new Date()],
    );
    await this.postgresService.query(
      'INSERT INTO user_sessions (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)',
      [sessionId, user.id, hashOf(secret), expiration()],
    );

    return {
      accessToken: await this.signAccessToken(user, sessionId),
      refreshToken: `${sessionId}.${secret}`,
    };
  }

  async refresh(refreshToken?: string): Promise<SessionTokens> {
    const token = this.parse(refreshToken);
    const tokens = token && (await this.rotate(token.sessionId, token.secret));
    if (!tokens) {
      throw new UnauthorizedException('Sessão expirada.');
    }
    return tokens;
  }

  async close(refreshToken?: string) {
    const token = this.parse(refreshToken);
    if (!token) {
      return;
    }
    await this.postgresService.query(
      'DELETE FROM user_sessions WHERE id = $1 AND $2 IN (token_hash, previous_token_hash)',
      [token.sessionId, hashOf(token.secret)],
    );
  }

  /** Devolve undefined, em vez de lancar, para que a exclusao da sessao nao seja desfeita. */
  private rotate(sessionId: string, secret: string) {
    return this.postgresService.withTransaction<SessionTokens | undefined>(
      async (client) => {
        const { rows } = await client.query<SessionRow>(
          `SELECT u.*, s.token_hash, s.previous_token_hash, s.rotated_at, s.expires_at
           FROM user_sessions s
           JOIN users u ON u.id = s.user_id AND u.active
           WHERE s.id = $1
           FOR UPDATE OF s`,
          [sessionId],
        );
        const [session] = rows;
        if (!session) {
          return undefined;
        }

        const hash = hashOf(secret);
        const now = Date.now();
        const isCurrent = session.token_hash === hash;
        const wasJustRotated =
          session.previous_token_hash === hash &&
          now - session.rotated_at.getTime() <= REUSE_TOLERANCE_MS;

        if (
          session.expires_at.getTime() <= now ||
          (!isCurrent && !wasJustRotated)
        ) {
          await client.query('DELETE FROM user_sessions WHERE id = $1', [
            sessionId,
          ]);
          return undefined;
        }

        const accessToken = await this.signAccessToken(session, sessionId);
        if (!isCurrent) {
          return { accessToken };
        }

        const nextSecret = newSecret();
        await client.query(
          `UPDATE user_sessions
           SET token_hash = $1, previous_token_hash = $2, rotated_at = $3, expires_at = $4
           WHERE id = $5`,
          [hashOf(nextSecret), hash, new Date(now), expiration(), sessionId],
        );
        return { accessToken, refreshToken: `${sessionId}.${nextSecret}` };
      },
    );
  }

  private parse(refreshToken?: string) {
    const match = /^([0-9a-f-]{36})\.([0-9a-f]{64})$/.exec(refreshToken ?? '');
    return match && { sessionId: match[1], secret: match[2] };
  }

  private signAccessToken(user: UsersTable, sessionId: string) {
    return this.jwtService.signAsync({
      sub: user.id,
      sid: sessionId,
      accountId: user.account_id,
      email: user.email,
      name: user.name,
      // So para a interface; a permissao e conferida no banco (RolesGuard)
      role: user.role,
    });
  }
}
