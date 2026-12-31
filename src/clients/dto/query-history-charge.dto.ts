import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min, IsUUID, IsDateString } from 'class-validator';

export class QueryHistoryChargeDto {
  @ApiPropertyOptional()
  @IsOptional()
  search?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  clientId?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  startDate?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  endDate?: string;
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
  sortBy?: string;
  @ApiPropertyOptional()
  @IsOptional()
  orderDir?: 'asc' | 'desc';
  accountId: string;
  constructor(partial: Partial<QueryHistoryChargeDto>) {
    Object.assign(this, partial);
    this.perPage = this.perPage || 10;
    this.page = this.page || 1;
    this.orderDir = this.orderDir || 'asc';
    this.sortBy = this.sortBy || 'created_at';
  }
}
