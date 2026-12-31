import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { CreateSigninDto } from './dto/create-signin.dto';
import {
  HASHING_PROVIDER,
  HashingProvider,
} from 'src/libs/src/hashing/contract/hashing-provider.interface';
import { PostgresService } from 'src/postgres/postgres.service';
import { UsersTable } from 'src/users/ports/users-table.interface';
import { SessionsService, SessionTokens } from './sessions.service';

@Injectable()
export class SigninService {
  private readonly unknownUserHash: Promise<string>;

  constructor(
    private readonly postgresService: PostgresService,
    @Inject(HASHING_PROVIDER)
    private readonly hashingProvider: HashingProvider,
    private readonly sessionsService: SessionsService,
  ) {
    this.unknownUserHash = this.hashingProvider.hash(randomUUID());
  }

  async create(createSigninDto: CreateSigninDto): Promise<SessionTokens> {
    const res = await this.postgresService.query<UsersTable>(
      'SELECT * FROM users WHERE lower(email) = lower($1)',
      [createSigninDto.email],
    );
    if (res.length === 0) {
      // Mesmo tempo de quem existe, para nao revelar quais e-mails tem cadastro
      await this.hashingProvider.compare(
        createSigninDto.password,
        await this.unknownUserHash,
      );
      throw new UnauthorizedException('E-mail ou senha inválidos.');
    }
    const user = res[0];
    const passwordMatch = await this.hashingProvider.compare(
      createSigninDto.password,
      user.password,
    );
    if (!passwordMatch) {
      throw new UnauthorizedException('E-mail ou senha inválidos.');
    }
    // So depois da senha, para nao revelar a quem nao a tem que o usuario existe
    if (!user.active) {
      throw new UnauthorizedException(
        'Usuário inativo. Fale com o administrador da conta.',
      );
    }
    return this.sessionsService.open(user);
  }
}
