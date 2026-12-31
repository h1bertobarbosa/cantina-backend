import { Module } from '@nestjs/common';
import { BillingsService } from './billings.service';
import { BillingsController } from './billings.controller';
import { LibsModule } from 'src/libs/libs.module';
import { LoggerModule } from '../logger/logger.module';
import { BillingLedgerService } from './billing-ledger.service';

@Module({
  imports: [LibsModule, LoggerModule],
  controllers: [BillingsController],
  providers: [BillingsService, BillingLedgerService],
  exports: [BillingLedgerService],
})
export class BillingsModule {}
