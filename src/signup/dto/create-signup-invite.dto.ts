import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateSignupInviteDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'Informe para quem é o convite.' })
  @IsNotEmpty({ message: 'Informe para quem é o convite.' })
  @MaxLength(120, { message: 'Use até 120 caracteres.' })
  @ApiProperty({ description: 'Para quem é o convite' })
  description: string;
}
