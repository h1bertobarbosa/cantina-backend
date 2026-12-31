import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  IsStrongPassword,
} from 'class-validator';

export class CreateUserDto {
  @IsString()
  @ApiProperty()
  name: string;
  @IsEmail({}, { message: 'Informe um e-mail valido.' })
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
        'A senha deve ter 8 caracteres, com maiuscula, minuscula e numero.',
    },
  )
  password: string;
  @IsOptional()
  accountId: string;
}
