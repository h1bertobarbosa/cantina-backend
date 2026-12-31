import { registerAs } from '@nestjs/config';

export default registerAs('http', () => {
  const origins = (process.env.CORS_ORIGIN || '*')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    // true devolve a origem de quem chamou: com cookie, o navegador recusa '*'
    corsOrigin: origins.includes('*') ? true : origins,
    swaggerEnabled: process.env.SWAGGER_ENABLED
      ? process.env.SWAGGER_ENABLED === 'true'
      : process.env.NODE_ENV !== 'production',
  };
});
