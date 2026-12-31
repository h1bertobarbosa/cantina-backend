import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';

export class CheckSignupInviteDto {
  @IsString({ message: 'O cadastro só é feito com um link de convite.' })
  @ApiProperty()
  inviteToken: string;
}
