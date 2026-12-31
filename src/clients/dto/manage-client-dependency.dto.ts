import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class ManageClientDependencyDto {
  @ApiProperty()
  @IsUUID()
  dependentClientId: string;
}
