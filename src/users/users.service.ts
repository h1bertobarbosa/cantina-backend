import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import {
  HASHING_PROVIDER,
  HashingProvider,
} from 'src/libs/src/hashing/contract/hashing-provider.interface';
import { UserSession } from 'src/signin/decorators/user.decorator';
import { PostgresService } from 'src/postgres/postgres.service';
import { isUniqueViolation } from 'src/postgres/is-unique-violation';
import {
  GUID_PROVIDER,
  GuidProvider,
} from 'src/libs/src/guid/contract/guid-provider.interface';
import { UsersTable } from './ports/users-table.interface';
import { OutputUserDto } from './dto/output-user.dto';
import { QueryUserDto } from './dto/query-user.dto';
import { UpdatePasswordUserDto } from './dto/update-password-user.dto';

export interface InputGetById {
  id: string;
  accountId: string;
}
export interface InputRemoveUser extends InputGetById {
  currentUserId: string;
}
export interface InputUpdateUserStatus extends InputRemoveUser {
  active: boolean;
}

const USERS_ORDER_BY_COLUMNS: Record<string, string> = {
  name: 'name',
  email: 'email',
  created_at: 'created_at',
  updated_at: 'updated_at',
};

@Injectable()
export class UsersService {
  constructor(
    private readonly postgresService: PostgresService,
    @Inject(HASHING_PROVIDER)
    private readonly hashingProvider: HashingProvider,
    @Inject(GUID_PROVIDER)
    private readonly guidProvider: GuidProvider,
  ) {}
  async create(createUserDto: CreateUserDto): Promise<OutputUserDto> {
    const [user] = await this.saveUser(
      'INSERT INTO users(id, account_id, name, email, password, role) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [
        this.guidProvider.generate(),
        createUserDto.accountId,
        createUserDto.name,
        createUserDto.email,
        await this.hashingProvider.hash(createUserDto.password),
        createUserDto.role ?? 'operator',
      ],
    );
    return OutputUserDto.fromTable(user);
  }

  async findAll(queryUserDto: QueryUserDto) {
    const params: (string | number)[] = [queryUserDto.accountId];
    const whereParts = ['account_id = $1'];

    if (queryUserDto.search) {
      whereParts.push(
        `(name ILIKE $${params.length + 1} OR email ILIKE $${params.length + 1})`,
      );
      params.push(`%${queryUserDto.search}%`);
    }

    const safeOrderBy =
      USERS_ORDER_BY_COLUMNS[queryUserDto.orderBy || 'name'] ||
      USERS_ORDER_BY_COLUMNS.name;
    const safeOrderDir =
      queryUserDto.orderDir?.toLowerCase() === 'desc' ? 'DESC' : 'ASC';
    const limitIndex = params.length + 1;
    const offsetIndex = params.length + 2;
    const whereClause = whereParts.join(' AND ');

    const [users, row] = await Promise.all([
      this.postgresService.query<UsersTable>(
        `SELECT * FROM users WHERE ${whereClause} ORDER BY ${safeOrderBy} ${safeOrderDir} LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
        [
          ...params,
          queryUserDto.perPage,
          (queryUserDto.page - 1) * queryUserDto.perPage,
        ],
      ),
      this.postgresService.query<UsersTable>(
        `SELECT COUNT(*) FROM users WHERE ${whereClause}`,
        params,
      ),
    ]);

    return {
      data: users.map((user) => OutputUserDto.fromTable(user)),
      meta: {
        page: queryUserDto.page,
        perPage: queryUserDto.perPage,
        total: Number(row[0]['count']),
      },
    };
  }

  async findOne({ id, accountId }: InputGetById) {
    const [user] = await this.postgresService.query<UsersTable>(
      `SELECT * FROM users WHERE id = $1`,
      [id],
    );
    if (!user || user.account_id !== accountId) {
      throw new NotFoundException('Usuário não encontrado.');
    }
    return OutputUserDto.fromTable(user);
  }

  async update(updateUserDto: UpdateUserDto, currentUserId: string) {
    // Garante tambem que a conta nunca fique sem administrador
    if (updateUserDto.role && updateUserDto.id === currentUserId) {
      throw new BadRequestException('Você não pode alterar o próprio perfil.');
    }
    await this.assertCanChange(
      updateUserDto.id,
      updateUserDto.accountId,
      currentUserId,
    );

    const [user] = await this.saveUser(
      `UPDATE users SET name = COALESCE($1, name), email = COALESCE($2, email), role = COALESCE($3, role), updated_at = $4 WHERE id = $5 AND account_id = $6 RETURNING *`,
      [
        updateUserDto.name,
        updateUserDto.email,
        updateUserDto.role,
        new Date(),
        updateUserDto.id,
        updateUserDto.accountId,
      ],
    );
    if (!user || user.account_id !== updateUserDto.accountId) {
      throw new NotFoundException('Usuário não encontrado.');
    }
    return OutputUserDto.fromTable(user);
  }

  async remove({ id, accountId, currentUserId }: InputRemoveUser) {
    if (id === currentUserId) {
      throw new BadRequestException('Você não pode excluir o próprio usuário.');
    }
    await this.assertCanChange(id, accountId, currentUserId);

    await this.postgresService.query<UsersTable>(
      `DELETE FROM users WHERE id = $1 AND account_id = $2`,
      [id, accountId],
    );
  }

  async updatePassword(
    updateUserDto: UpdatePasswordUserDto,
    currentUser: Pick<UserSession, 'sub' | 'sid'>,
  ) {
    const { id, accountId } = updateUserDto;
    await this.assertCanChange(id, accountId, currentUser.sub);

    const password = await this.hashingProvider.hash(updateUserDto.password);
    const user = await this.postgresService.withTransaction(async (client) => {
      const { rows } = await client.query<UsersTable>(
        `UPDATE users SET password = $1, updated_at = $2 WHERE id = $3 AND account_id = $4 RETURNING *`,
        [password, new Date(), id, accountId],
      );
      if (rows.length) {
        // Quem troca a propria senha continua conectado so onde esta
        await client.query(
          'DELETE FROM user_sessions WHERE user_id = $1 AND id IS DISTINCT FROM $2',
          [id, currentUser.sid ?? null],
        );
      }
      return rows[0];
    });
    if (!user || user.account_id !== updateUserDto.accountId) {
      throw new NotFoundException('Usuário não encontrado.');
    }
    return OutputUserDto.fromTable(user);
  }

  async updateStatus({
    id,
    accountId,
    currentUserId,
    active,
  }: InputUpdateUserStatus) {
    if (id === currentUserId) {
      throw new BadRequestException(
        'Você não pode ativar ou desativar o próprio usuário.',
      );
    }
    await this.assertCanChange(id, accountId, currentUserId);

    const user = await this.postgresService.withTransaction(async (client) => {
      const { rows } = await client.query<UsersTable>(
        'UPDATE users SET active = $1, updated_at = $2 WHERE id = $3 AND account_id = $4 RETURNING *',
        [active, new Date(), id, accountId],
      );
      if (rows.length && !active) {
        await client.query('DELETE FROM user_sessions WHERE user_id = $1', [
          id,
        ]);
      }
      return rows[0];
    });
    if (!user) {
      throw new NotFoundException('Usuário não encontrado.');
    }
    return OutputUserDto.fromTable(user);
  }

  /** Sem isto, um administrador assumiria o acesso do auditor trocando a senha ou o e-mail dele. */
  private async assertCanChange(
    id: string,
    accountId: string,
    currentUserId: string,
  ) {
    if (id === currentUserId) {
      return;
    }
    const [user] = await this.postgresService.query<UsersTable>(
      'SELECT role FROM users WHERE id = $1 AND account_id = $2',
      [id, accountId],
    );
    if (user?.role === 'auditor') {
      throw new ForbiddenException(
        'Só o próprio auditor pode alterar o acesso dele.',
      );
    }
  }

  private async saveUser(sql: string, params: unknown[]) {
    try {
      return await this.postgresService.query<UsersTable>(sql, params);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('E-mail já cadastrado.');
      }
      throw error;
    }
  }
}
