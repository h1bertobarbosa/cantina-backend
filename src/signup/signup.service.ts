import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { PoolClient } from 'pg';
import { CreateSignupDto } from './dto/create-signup.dto';
import { OutputSignupDto } from './dto/output-signup.dto';
import { SignupInvitesService } from './signup-invites.service';
import { PostgresService } from 'src/postgres/postgres.service';
import { isUniqueViolation } from 'src/postgres/is-unique-violation';
import {
  HASHING_PROVIDER,
  HashingProvider,
} from 'src/libs/src/hashing/contract/hashing-provider.interface';
import {
  GUID_PROVIDER,
  GuidProvider,
} from 'src/libs/src/guid/contract/guid-provider.interface';

@Injectable()
export class SignupService {
  constructor(
    private readonly postgresService: PostgresService,
    @Inject(HASHING_PROVIDER)
    private readonly hashingProvider: HashingProvider,
    @Inject(GUID_PROVIDER)
    private readonly guidProvider: GuidProvider,
    private readonly invitesService: SignupInvitesService,
  ) {}
  private slugfy(value: string) {
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, '')
      .replace(/\s/g, '-');
  }
  async create(createSignupDto: CreateSignupDto): Promise<OutputSignupDto> {
    try {
      return await this.postgresService.withTransaction((client) =>
        this.register(client, createSignupDto),
      );
    } catch (e) {
      if (isUniqueViolation(e, 'users_email_lower_idx')) {
        throw new ConflictException('E-mail já cadastrado.');
      }
      throw e;
    }
  }

  private async register(
    client: PoolClient,
    createSignupDto: CreateSignupDto,
  ): Promise<OutputSignupDto> {
    const inviteId = await this.invitesService.lock(
      client,
      createSignupDto.inviteToken,
    );
    const slug = this.slugfy(createSignupDto.companyName);
    const res = await client.query(
      'SELECT count(id) FROM accounts WHERE slug = $1',
      [slug],
    );
    if (res.rows[0].count > 0) {
      throw new BadRequestException(
        'Já existe uma conta com este nome de empresa.',
      );
    }

    const resAccount = await client.query(
      'INSERT INTO accounts (id,name, email, document,slug) VALUES ($1, $2, $3, $4, $5) RETURNING *',
      [
        this.guidProvider.generate(),
        createSignupDto.companyName,
        createSignupDto.companyEmail,
        createSignupDto.companyDocument,
        slug,
      ],
    );
    const accountId = resAccount.rows[0].id;

    const resUser = await client.query(
      'INSERT INTO users(id, account_id, name, email, password, role) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [
        this.guidProvider.generate(),
        accountId,
        createSignupDto.name,
        createSignupDto.email,
        await this.hashingProvider.hash(createSignupDto.password),
        'admin',
      ],
    );
    await this.invitesService.markAsUsed(client, inviteId, accountId);

    return {
      id: resUser.rows[0].id,
      companyName: createSignupDto.companyName,
      companyEmail: createSignupDto.companyEmail,
      companyDocument: createSignupDto.companyDocument,
      name: createSignupDto.name,
      email: createSignupDto.email,
      createdAt: resUser.rows[0].createdAt,
    };
  }
}
