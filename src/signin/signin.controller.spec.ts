import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import request from 'supertest';
import { signinThrottlerConfig } from './config/signin-throttler.config';
import { SigninController } from './signin.controller';
import { SigninService } from './signin.service';

describe('SigninController rate limit', () => {
  let app: INestApplication;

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
    await app.init();
  });

  afterEach(() => app.close());

  const signin = (email: string) =>
    request(app.getHttpServer()).post('/signin').send({ email, password: 'x' });

  it('blocks the 11th attempt for an e-mail without affecting other users', async () => {
    for (let attempt = 0; attempt < 10; attempt++) {
      await signin('ana@example.com').expect(201);
    }

    await signin('ANA@example.com').expect(429);
    await signin('bia@example.com').expect(201);
  });
});
