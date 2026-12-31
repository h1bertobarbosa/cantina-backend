import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  IsStrongPassword,
} from 'class-validator';
import { ASSIGNABLE_ROLES, AssignableRole } from '../user-role';

export class CreateUserDto {
  @IsString()
  @ApiProperty()
  name: string;
  @IsEmail({}, { message: 'Informe um e-mail válido.' })
  @ApiProperty()
  email: string;
  @ApiProperty()
  @IsStrongPassword(
    {
      minLength: 8,
      minLowercase: 1,
      minUppercase: 1,
      minNumbers: 1,
      minSymbols: 0,
    },
    {
      message:
        'A senha deve ter 8 caracteres, com maiúscula, minúscula e número.',
    },
  )
  password: string;
  @ApiPropertyOptional({ enum: ASSIGNABLE_ROLES, default: 'operator' })
  @IsOptional()
  @IsIn(ASSIGNABLE_ROLES)
  role?: AssignableRole;
  @IsOptional()
  accountId: string;
}
