import { plainToInstance, Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  MinLength,
  NotEquals,
  ValidateIf,
  validateSync,
} from 'class-validator';

export class EnvironmentVariables {
  @IsOptional()
  @IsString()
  NODE_ENV?: string;

  /** Tag do deploy, exibida em /healthcheck. Definida no build da imagem. */
  @IsOptional()
  @IsString()
  APP_VERSION?: string;

  @IsString()
  @IsNotEmpty()
  @MinLength(32)
  JWT_SECRET: string;

  @IsOptional()
  @Matches(/^\d+[smhd]$/, {
    message: 'JWT_EXPIRES_IN must look like 30m, 12h or 7d',
  })
  JWT_EXPIRES_IN?: string;

  @IsString()
  @IsNotEmpty()
  PG_HOST: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(65535)
  PG_PORT?: number;

  @IsString()
  @IsNotEmpty()
  PG_USER: string;

  @IsString()
  @IsNotEmpty()
  PG_PASS: string;

  @IsString()
  @IsNotEmpty()
  PG_DB: string;

  /**
   * Origens aceitas, separadas por virgula. Obrigatoria em producao, porque a
   * sessao usa cookie. Fora dela, sem valor aceita qualquer uma.
   */
  @ValidateIf(({ NODE_ENV }) => NODE_ENV === 'production')
  @IsString()
  @NotEquals('*')
  CORS_ORIGIN?: string;

  @IsOptional()
  @Transform(({ value }) => ({ true: true, false: false })[value] ?? value)
  @IsBoolean()
  SWAGGER_ENABLED?: boolean;
}

/** Interrompe a inicializacao, sem expor valores, se a configuracao for invalida. */
export function validateEnv(config: Record<string, unknown>) {
  // Variavel declarada sem valor (ex.: "PG_PORT=") equivale a nao definida
  const defined = Object.fromEntries(
    Object.entries(config).filter(([, value]) => value !== ''),
  );
  const errors = validateSync(plainToInstance(EnvironmentVariables, defined));
  if (errors.length) {
    const details = errors.flatMap((error) => Object.values(error.constraints));
    throw new Error(`Invalid environment variables: ${details.join('; ')}`);
  }
  return config;
}
