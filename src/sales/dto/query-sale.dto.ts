import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min } from 'class-validator';

export class QuerySaleDto {
  @ApiPropertyOptional()
  @IsOptional()
  search?: string;
  @ApiPropertyOptional()
  @IsOptional()
  clientId?: string;
  @ApiPropertyOptional()
  @IsOptional()
  amount?: number;
  @ApiPropertyOptional()
  @IsOptional()
  createdAt?: Date;
  @ApiPropertyOptional()
  @IsOptional()
  purchasedAt?: Date;
  @ApiPropertyOptional()
  @IsOptional()
  payedAt?: Date;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  perPage?: number;
  @ApiPropertyOptional()
  @IsOptional()
  orderBy?: string;
  @ApiPropertyOptional()
  @IsOptional()
  orderDir?: 'asc' | 'desc';
  accountId: string;
  constructor(partial: Partial<QuerySaleDto>) {
    Object.assign(this, partial);
    this.perPage = this.perPage || 10;
    this.page = this.page || 1;
    this.orderDir = this.orderDir || 'desc';
    this.orderBy = this.orderBy || 'created_at';
  }
}
