import { Module, Global, DynamicModule, LoggerService } from '@nestjs/common';
import { Pool } from 'pg';
import { ConfigService } from '@nestjs/config';
import { PostgresService } from './postgres.service';
import { LoggerModule } from '../logger/logger.module';
import { LOGGER } from '../logger/logger.const';

@Global()
@Module({})
export class PostgresModule {
  static forRootAsync(): DynamicModule {
    const poolProvider = {
      provide: 'PG_POOL',
      inject: [ConfigService, LOGGER],
      useFactory: async (
        configService: ConfigService,
        logger: LoggerService,
      ) => {
        const pool = new Pool({
          user: configService.get<string>('pg.user'),
          host: configService.get<string>('pg.host'),
          database: configService.get<string>('pg.database'),
          password: configService.get<string>('pg.password'),
          port: configService.get<number>('pg.port'),
        });
        // Sem este listener, a queda de uma conexao ociosa derruba o processo
        pool.on('error', (error) =>
          logger.error(
            `Idle database connection lost: ${error.message}`,
            error.stack,
            PostgresModule.name,
          ),
        );
        return pool;
      },
    };

    return {
      module: PostgresModule,
      imports: [LoggerModule],
      providers: [poolProvider, PostgresService],
      exports: [PostgresService],
    };
  }
}
