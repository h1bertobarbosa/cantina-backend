import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PoolClient } from 'pg';
import {
  GUID_PROVIDER,
  GuidProvider,
} from 'src/libs/src/guid/contract/guid-provider.interface';
import { PostgresService } from 'src/postgres/postgres.service';
import {
  OutputSignupInviteDto,
  SignupInvitesTable,
} from './dto/output-signup-invite.dto';
import { QuerySignupInviteDto } from './dto/query-signup-invite.dto';

const INVITE_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

const hashOf = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const invalidInvite = () =>
  new BadRequestException('Este convite não existe, já foi usado ou venceu.');

@Injectable()
export class SignupInvitesService {
  constructor(
    private readonly postgresService: PostgresService,
    @Inject(GUID_PROVIDER)
    private readonly guidProvider: GuidProvider,
  ) {}

  /** O codigo so existe nesta resposta: no banco fica apenas o hash. */
  async create(description: string, createdBy: string) {
    const token = randomBytes(32).toString('hex');
    const [row] = await this.postgresService.query<SignupInvitesTable>(
      `INSERT INTO signup_invites (id, token_hash, description, created_by, expires_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [
        this.guidProvider.generate(),
        hashOf(token),
        description,
        createdBy,
        new Date(Date.now() + INVITE_DURATION_MS),
      ],
    );
    return { ...OutputSignupInviteDto.fromTable(row), token };
  }

  async findAll({ page, perPage }: QuerySignupInviteDto) {
    const [rows, [{ total }]] = await Promise.all([
      this.postgresService.query<SignupInvitesTable>(
        `SELECT i.*, a.name AS account_name
         FROM signup_invites i
         LEFT JOIN accounts a ON a.id = i.account_id
         ORDER BY i.created_at DESC, i.id DESC
         LIMIT $1 OFFSET $2`,
        [perPage, (page - 1) * perPage],
      ),
      this.postgresService.query<{ total: number }>(
        'SELECT count(*)::int AS total FROM signup_invites',
      ),
    ]);
    return {
      data: rows.map(OutputSignupInviteDto.fromTable),
      meta: { page, perPage, total },
    };
  }

  /** Convite usado fica no historico. */
  async remove(id: string) {
    const removed = await this.postgresService.query(
      'DELETE FROM signup_invites WHERE id = $1 AND used_at IS NULL RETURNING id',
      [id],
    );
    if (!removed.length) {
      throw new NotFoundException('Convite não encontrado ou já usado.');
    }
  }

  async check(token: string) {
    const found = await this.postgresService.query(
      'SELECT id FROM signup_invites WHERE token_hash = $1 AND used_at IS NULL AND expires_at > $2',
      [hashOf(token), new Date()],
    );
    if (!found.length) {
      throw invalidInvite();
    }
  }

  /** Trava o convite ate o fim da transacao: dois cadastros nao usam o mesmo. */
  async lock(client: PoolClient, token: string): Promise<string> {
    const { rows } = await client.query<{ id: string }>(
      'SELECT id FROM signup_invites WHERE token_hash = $1 AND used_at IS NULL AND expires_at > $2 FOR UPDATE',
      [hashOf(token), new Date()],
    );
    if (!rows.length) {
      throw invalidInvite();
    }
    return rows[0].id;
  }

  async markAsUsed(client: PoolClient, id: string, accountId: string) {
    await client.query(
      'UPDATE signup_invites SET used_at = $1, account_id = $2 WHERE id = $3',
      [new Date(), accountId, id],
    );
  }
}
