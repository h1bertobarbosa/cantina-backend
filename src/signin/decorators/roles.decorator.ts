import { SetMetadata } from '@nestjs/common';
import { UserRole } from 'src/users/user-role';

export const ROLES_KEY = 'roles';

export interface RolesRule {
  roles: UserRole[];
  /** Libera tambem quando o `:id` da rota e o do proprio usuario. */
  allowSelf: boolean;
}

export const Roles = (...roles: UserRole[]) =>
  SetMetadata<string, RolesRule>(ROLES_KEY, { roles, allowSelf: false });

export const RolesOrSelf = (...roles: UserRole[]) =>
  SetMetadata<string, RolesRule>(ROLES_KEY, { roles, allowSelf: true });
