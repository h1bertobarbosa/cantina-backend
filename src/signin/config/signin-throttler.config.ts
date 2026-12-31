import { normalizeIp, ThrottlerModuleOptions } from '@nestjs/throttler';

const ONE_MINUTE_MS = 60_000;
const ipOf = (req: Record<string, any>) => normalizeIp(req.ip);

export const signinThrottlerConfig: Exclude<ThrottlerModuleOptions, unknown[]> =
  {
    throttlers: [
      // Quem testa muitos e-mails; com folga para varias pessoas na mesma rede
      { name: 'ip', limit: 30, ttl: ONE_MINUTE_MS, getTracker: ipOf },
      // Quem insiste em um e-mail; o IP na chave evita bloquear o dono da conta
      {
        limit: 10,
        ttl: ONE_MINUTE_MS,
        getTracker: (req) =>
          `${ipOf(req)}-${String(req.body?.email).trim().toLowerCase()}`,
      },
    ],
    errorMessage:
      'Muitas tentativas de login. Aguarde um minuto e tente novamente.',
  };
