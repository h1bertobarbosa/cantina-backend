import { ApiProperty } from '@nestjs/swagger';

export type SignupInviteStatus = 'pending' | 'used' | 'expired';

export interface SignupInvitesTable {
  id: string;
  description: string;
  expires_at: Date;
  used_at: Date | null;
  created_at: Date;
  account_name?: string | null;
}

export class OutputSignupInviteDto {
  @ApiProperty()
  id: string;
  @ApiProperty()
  description: string;
  @ApiProperty({ enum: ['pending', 'used', 'expired'] })
  status: SignupInviteStatus;
  @ApiProperty()
  createdAt: Date;
  @ApiProperty()
  expiresAt: Date;
  @ApiProperty({ nullable: true })
  usedAt: Date | null;
  @ApiProperty({ nullable: true, description: 'Empresa cadastrada' })
  accountName: string | null;

  constructor(partial: Partial<OutputSignupInviteDto>) {
    Object.assign(this, partial);
  }

  static fromTable(row: SignupInvitesTable) {
    return new OutputSignupInviteDto({
      id: row.id,
      description: row.description,
      status: statusOf(row),
      createdAt: row.created_at,
      expiresAt: row.expires_at,
      usedAt: row.used_at,
      accountName: row.account_name ?? null,
    });
  }
}

function statusOf(row: SignupInvitesTable): SignupInviteStatus {
  if (row.used_at) {
    return 'used';
  }
  return row.expires_at.getTime() <= Date.now() ? 'expired' : 'pending';
}
