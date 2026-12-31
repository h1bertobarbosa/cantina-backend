import { Module } from '@nestjs/common';
import { SigninService } from './signin.service';
import { SigninController } from './signin.controller';
import { JwtModule } from '@nestjs/jwt';
import { LibsModule } from 'src/libs/libs.module';
import { ConfigService } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { AuthController } from './auth.controller';
import { SessionsService } from './sessions.service';
import { AuthGuard } from './auth.guard';
import { RolesGuard } from './roles.guard';
import { ThrottlerModule } from '@nestjs/throttler';
import { PostgresService } from 'src/postgres/postgres.service';
import { PostgresThrottlerStorage } from './postgres-throttler.storage';
import { signinThrottlerConfig } from './config/signin-throttler.config';

@Module({
  imports: [
    LibsModule,
    ThrottlerModule.forRootAsync({
      inject: [PostgresService],
      useFactory: (postgresService: PostgresService) => ({
        ...signinThrottlerConfig,
        storage: new PostgresThrottlerStorage(postgresService),
      }),
    }),
    JwtModule.registerAsync({
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('jwt.secret'),
        signOptions: { expiresIn: configService.get('jwt.expiresIn') },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [SigninController, AuthController],
  providers: [
    ...getPoviders(),
    SessionsService,
    {
      provide: APP_GUARD,
      useClass: AuthGuard,
    },
    // Depois do AuthGuard: depende do usuario autenticado
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
  exports: [...getPoviders()],
})
export class SigninModule {}

function getPoviders() {
  return [SigninService];
}
