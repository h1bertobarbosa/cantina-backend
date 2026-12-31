import { INestApplication, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthController } from './auth.controller';
import { SessionsService } from './sessions.service';

describe('AuthController', () => {
  const sessions = { refresh: jest.fn(), close: jest.fn() };
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: SessionsService, useValue: sessions }],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });

  afterAll(() => app.close());

  const post = (path: string) =>
    request(app.getHttpServer())
      .post(path)
      .set('Cookie', 'other=1; refreshToken=old');

  it('keeps the refresh token out of the response body', async () => {
    sessions.refresh.mockResolvedValue({
      accessToken: 'access',
      refreshToken: 'new',
    });

    const response = await post('/auth/refresh').expect(200);

    expect(sessions.refresh).toHaveBeenCalledWith('old');
    expect(response.body).toEqual({ accessToken: 'access' });
    expect(response.headers['set-cookie'][0]).toMatch(
      /^refreshToken=new; Max-Age=604800; Path=\/auth; .*HttpOnly; SameSite=Strict$/,
    );
  });

  it('keeps the cookie when another tab has just renewed it', async () => {
    sessions.refresh.mockResolvedValue({ accessToken: 'access' });

    const response = await post('/auth/refresh').expect(200);

    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('answers 401 when the session is over', async () => {
    sessions.refresh.mockRejectedValue(new UnauthorizedException());
    await post('/auth/refresh').expect(401);
  });

  it('ends the session and clears the cookie on logout', async () => {
    const response = await post('/auth/logout').expect(204);

    expect(sessions.close).toHaveBeenCalledWith('old');
    expect(response.headers['set-cookie'][0]).toMatch(
      /^refreshToken=; Path=\/auth; Expires=Thu, 01 Jan 1970/,
    );
  });
});
