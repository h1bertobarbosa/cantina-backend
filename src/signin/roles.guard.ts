import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PostgresService } from 'src/postgres/postgres.service';
import { UserRole } from 'src/users/user-role';
import { ROLES_KEY, RolesRule } from './decorators/roles.decorator';
import { UserSession } from './decorators/user.decorator';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly postgresService: PostgresService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.getAllAndOverride<RolesRule>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!rule) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user: UserSession = request.user;
    if (rule.allowSelf && request.params.id === user.sub) {
      return true;
    }

    // O papel vem do banco, e nao do token, para que uma mudanca valha na hora
    const [current] = await this.postgresService.query<{ role: UserRole }>(
      'SELECT role FROM users WHERE id = $1 AND account_id = $2 AND active',
      [user.sub, user.accountId],
    );
    if (!current || !rule.roles.includes(current.role)) {
      throw new ForbiddenException('Você não tem permissão para esta ação.');
    }
    return true;
  }
}
