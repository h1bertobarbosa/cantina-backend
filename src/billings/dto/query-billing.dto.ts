import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Min, IsUUID } from 'class-validator';
import { TransactionPaymentMethodEnum } from '../../transactions/value-objects/transaction-payment-method.vo';

export class QueryBillingDto {
  @ApiPropertyOptional()
  @IsOptional()
  search?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  clientId?: string;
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
  @ApiPropertyOptional({ enum: TransactionPaymentMethodEnum })
  @IsOptional()
  paymentMethod?: string;
  @ApiPropertyOptional()
  @IsOptional()
  status?: 'open' | 'partial' | 'paid' | 'credit_balance';
  accountId: string;
  constructor(partial: Partial<QueryBillingDto>) {
    Object.assign(this, partial);
    this.perPage = this.perPage || 10;
    this.page = this.page || 1;
    this.orderDir = this.orderDir || 'desc';
    this.orderBy = this.orderBy || 'created_at';
    this.paymentMethod = this.paymentMethod || '';
    this.status = this.status || undefined;
  }
}
