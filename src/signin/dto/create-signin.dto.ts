import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString } from 'class-validator';

export class CreateSigninDto {
  @ApiProperty()
  @IsEmail({}, { message: 'Informe um e-mail valido.' })
  email: string;
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  password: string;
}
