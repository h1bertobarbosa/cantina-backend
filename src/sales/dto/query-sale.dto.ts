import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min, IsUUID, IsDateString } from 'class-validator';

export class QuerySaleDto {
  @ApiPropertyOptional()
  @IsOptional()
  search?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  clientId?: string;
  @ApiPropertyOptional()
  @IsOptional()
  amount?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  createdAt?: Date;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  purchasedAt?: Date;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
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
