import { ApiProperty } from '@nestjs/swagger';
import { USER_ROLES, UserRole } from '../user-role';
import { UsersTable } from '../ports/users-table.interface';

export class OutputUserDto {
  @ApiProperty()
  readonly id: string;
  @ApiProperty()
  readonly name: string;
  @ApiProperty()
  readonly email: string;
  @ApiProperty({ enum: USER_ROLES })
  readonly role: UserRole;
  @ApiProperty()
  readonly active: boolean;
  @ApiProperty()
  readonly createdAt: Date;
  @ApiProperty()
  readonly updatedAt: Date;

  constructor(user: any) {
    this.id = user.id;
    this.name = user.name;
    this.email = user.email;
    this.role = user.role;
    this.active = user.active;
    this.createdAt = user.created_at;
    this.updatedAt = user.updated_at;
  }

  static fromTable(user: UsersTable) {
    return new OutputUserDto(user);
  }
}
