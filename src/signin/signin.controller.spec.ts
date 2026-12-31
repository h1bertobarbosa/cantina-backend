import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { signinThrottlerConfig } from './config/signin-throttler.config';
import { SigninController } from './signin.controller';
import { SigninService } from './signin.service';

describe('SigninController rate limit', () => {
  let app: NestExpressApplication;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot(signinThrottlerConfig)],
      controllers: [SigninController],
      providers: [
        {
          provide: SigninService,
          useValue: { create: jest.fn().mockResolvedValue({}) },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.set('trust proxy', 1);
    await app.init();
  });

  afterEach(() => app.close());

  // O proxy acrescenta o IP real no fim do cabecalho
  const signin = (email: string, ip = '203.0.113.1', forged = '') =>
    request(app.getHttpServer())
      .post('/signin')
      .set('X-Forwarded-For', `${forged}${ip}`)
      .send({ email, password: 'x' });

  it('blocks the 11th attempt for an e-mail without affecting other users', async () => {
    for (let attempt = 0; attempt < 10; attempt++) {
      await signin('ana@example.com').expect(201);
    }

    await signin('ANA@example.com').expect(429);
    await signin('bia@example.com').expect(201);
  });

  it('does not lock the owner out when someone else insists on the e-mail', async () => {
    for (let attempt = 0; attempt < 11; attempt++) {
      await signin('ana@example.com');
    }

    await signin('ana@example.com', '203.0.113.2').expect(201);
  });

  it('caps the attempts for an e-mail coming from many addresses', async () => {
    for (let attempt = 0; attempt < 50; attempt++) {
      await signin('ana@example.com', `203.0.113.${attempt}`).expect(201);
    }

    await signin('ana@example.com', '203.0.113.200').expect(429);
    await signin('bia@example.com', '203.0.113.200').expect(201);
  });

  it('blocks who tries many e-mails, even forging the address', async () => {
    for (let attempt = 0; attempt < 30; attempt++) {
      await signin(`user${attempt}@example.com`).expect(201);
    }

    await signin('other@example.com', undefined, '198.51.100.9, ').expect(429);
    await signin('other@example.com', '203.0.113.2').expect(201);
  });
});
