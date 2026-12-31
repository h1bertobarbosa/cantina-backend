import { Module } from '@nestjs/common';
import { SalesService } from './sales.service';
import { SalesController } from './sales.controller';
import { LibsModule } from 'src/libs/libs.module';
import { NewSaleService } from './new-sale.service';
import { TransactionsModule } from 'src/transactions/transactions.module';
import { LoggerModule } from '../logger/logger.module';
import { BillingsModule } from 'src/billings/billings.module';

@Module({
  imports: [LibsModule, TransactionsModule, LoggerModule, BillingsModule],
  controllers: [SalesController],
  providers: [SalesService, NewSaleService],
})
export class SalesModule {}
