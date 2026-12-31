import httpConfig from './http.config';
import { validateEnv } from './env.validation';

describe('validateEnv', () => {
  const env = {
    JWT_SECRET: 'segredo-de-teste-com-32-caracteres',
    PG_HOST: 'db',
    PG_USER: 'cantina',
    PG_PASS: 'senha',
    PG_DB: 'cantina',
  };

  it('accepts the required variables alone', () => {
    expect(validateEnv(env)).toBe(env);
  });

  it('accepts optional variables declared without a value', () => {
    const config = { ...env, PG_PORT: '', JWT_EXPIRES_IN: '' };
    expect(validateEnv(config)).toBe(config);
  });

  it.each(Object.keys(env))('rejects a missing %s', (name) => {
    expect(() => validateEnv({ ...env, [name]: '' })).toThrow(name);
  });

  it.each([
    ['JWT_SECRET', 'a'.repeat(31)],
    ['PG_PORT', 'abc'],
    ['JWT_EXPIRES_IN', '12'],
    ['SWAGGER_ENABLED', 'sim'],
  ])('rejects %s=%s', (name, value) => {
    expect(() => validateEnv({ ...env, [name]: value })).toThrow(name);
  });

  it('requires the frontend origin in production', () => {
    const production = { ...env, NODE_ENV: 'production' };
    expect(() => validateEnv(production)).toThrow('CORS_ORIGIN');
    expect(() => validateEnv({ ...production, CORS_ORIGIN: '*' })).toThrow(
      'CORS_ORIGIN',
    );
    const config = { ...production, CORS_ORIGIN: 'https://app.example.com' };
    expect(validateEnv(config)).toBe(config);
  });

  it('does not expose values in the error', () => {
    expect(() => validateEnv({ ...env, PG_PORT: 'abc' })).not.toThrow(
      /segredo-de-teste|senha/,
    );
  });
});

describe('httpConfig', () => {
  const original = process.env;
  afterEach(() => {
    process.env = original;
  });

  it.each([
    [{}, true, true],
    [{ NODE_ENV: 'production' }, true, false],
    [{ NODE_ENV: 'production', SWAGGER_ENABLED: 'true' }, true, true],
    [
      { CORS_ORIGIN: 'https://a.com, https://b.com' },
      ['https://a.com', 'https://b.com'],
      true,
    ],
  ])('reads %j', (env, corsOrigin, swaggerEnabled) => {
    process.env = env as NodeJS.ProcessEnv;
    expect(httpConfig()).toEqual({ corsOrigin, swaggerEnabled });
  });
});
