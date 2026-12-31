import { ConfigService } from '@nestjs/config';
import { AppController } from './app.controller';

describe('AppController', () => {
  it.each([
    [{ APP_VERSION: 'v1.2.3' }, 'v1.2.3'],
    [{ APP_VERSION: '' }, 'dev'],
    [{}, 'dev'],
  ])('reports the version for %j', (env, version) => {
    const configService = {
      get: (name: string) => env[name],
    } as ConfigService;

    expect(new AppController(configService).getHealth()).toEqual({
      status: 'UP',
      version,
    });
  });
});
