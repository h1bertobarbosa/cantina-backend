import { registerAs } from '@nestjs/config';

export default registerAs('http', () => {
  const origins = (process.env.CORS_ORIGIN || '*')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  return {
    corsOrigin: origins.includes('*') ? '*' : origins,
    swaggerEnabled: process.env.SWAGGER_ENABLED
      ? process.env.SWAGGER_ENABLED === 'true'
      : process.env.NODE_ENV !== 'production',
  };
});
