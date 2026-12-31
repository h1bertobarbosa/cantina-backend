import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { LOGGER } from '../logger/logger.const';
import { PostgresModule } from './postgres.module';

describe('PostgresModule', () => {
  it('logs the loss of an idle connection instead of crashing', async () => {
    const logger = { error: jest.fn() };
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
        PostgresModule.forRootAsync(),
      ],
    })
      .overrideProvider(LOGGER)
      .useValue(logger)
      .compile();
    const pool = module.get('PG_POOL');

    expect(() => pool.emit('error', new Error('terminated'))).not.toThrow();

    expect(logger.error).toHaveBeenCalledWith(
      'Idle database connection lost: terminated',
      expect.any(String),
      'PostgresModule',
    );
  });
});
