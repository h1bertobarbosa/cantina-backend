import { normalizeIp, ThrottlerModuleOptions } from '@nestjs/throttler';

const ONE_MINUTE_MS = 60_000;
const ipOf = (req: Record<string, any>) => normalizeIp(req.ip);
const emailOf = (req: Record<string, any>) =>
  String(req.body?.email).trim().toLowerCase();

export const signinThrottlerConfig: Exclude<ThrottlerModuleOptions, unknown[]> =
  {
    throttlers: [
      // Quem testa muitos e-mails; com folga para varias pessoas na mesma rede
      { name: 'ip', limit: 30, ttl: ONE_MINUTE_MS, getTracker: ipOf },
      // Quem insiste em um e-mail; o IP na chave evita bloquear o dono da conta
      {
        limit: 10,
        ttl: ONE_MINUTE_MS,
        getTracker: (req) => `${ipOf(req)}-${emailOf(req)}`,
      },
      // Quem ataca um e-mail a partir de muitos IPs. Fica por ultimo: tentativa ja
      // bloqueada acima nao conta, entao um IP sozinho nao bloqueia o dono da conta
      { name: 'email', limit: 50, ttl: ONE_MINUTE_MS, getTracker: emailOf },
    ],
    errorMessage:
      'Muitas tentativas de login. Aguarde um minuto e tente novamente.',
  };
