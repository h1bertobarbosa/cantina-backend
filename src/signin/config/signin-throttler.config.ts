import { ThrottlerModuleOptions } from '@nestjs/throttler';

// O e-mail entra na chave porque, atras de proxy, todos podem chegar com o mesmo IP.
export const signinThrottlerConfig: ThrottlerModuleOptions = {
  throttlers: [{ limit: 10, ttl: 60_000 }],
  getTracker: (req) =>
    `${req.ip}-${String(req.body?.email).trim().toLowerCase()}`,
  errorMessage:
    'Muitas tentativas de login. Aguarde um minuto e tente novamente.',
};
