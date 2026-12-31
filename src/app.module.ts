import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { PostgresModule } from './postgres/postgres.module';
import { SigninModule } from './signin/signin.module';
import { SignupModule } from './signup/signup.module';
import { ConfigModule } from '@nestjs/config';
import { ProductsModule } from './products/products.module';
import { ClientsModule } from './clients/clients.module';
import { SalesModule } from './sales/sales.module';
import { TransactionsModule } from './transactions/transactions.module';
import jwtConfig from './signin/config/jwt.config';
import pgConfig from './postgres/config/pg.config';
import httpConfig from './config/http.config';
import { validateEnv } from './config/env.validation';
import { LoggerModule } from './logger/logger.module';
import { BillingsModule } from './billings/billings.module';
import { UsersModule } from './users/users.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { LogsModule } from './logs/logs.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      cache: true,
      isGlobal: true,
      load: [jwtConfig, pgConfig, httpConfig],
      validate: validateEnv,
    }),
    PostgresModule.forRootAsync(),
    SigninModule,
    SignupModule,
    ProductsModule,
    ClientsModule,
    SalesModule,
    TransactionsModule,
    LoggerModule,
    BillingsModule,
    UsersModule,
    DashboardModule,
    LogsModule,
  ],
  controllers: [AppController],
  providers: [],
})
export class AppModule {}
