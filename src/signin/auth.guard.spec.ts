import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AuthGuard } from './auth.guard';

describe('AuthGuard token expiration', () => {
  const HOUR_IN_SECONDS = 3600;
  const secret = 'test-secret';
  const jwtService = new JwtService({ secret });
  const guard = new AuthGuard(
    jwtService,
    { getAllAndOverride: () => false } as unknown as Reflector,
    new ConfigService({ jwt: { secret, expiresIn: '12h' } }),
  );
  const activate = (token: string) =>
    guard.canActivate({
      getHandler: jest.fn(),
      getClass: jest.fn(),
      switchToHttp: () => ({
        getRequest: () => ({ headers: { authorization: `Bearer ${token}` } }),
      }),
    } as unknown as ExecutionContext);
  const tokenIssuedHoursAgo = (hours: number) =>
    jwtService.sign({
      sub: 'user-id',
      iat: Math.floor(Date.now() / 1000) - hours * HOUR_IN_SECONDS,
    });

  it('accepts a recent token', async () => {
    await expect(activate(tokenIssuedHoursAgo(1))).resolves.toBe(true);
  });

  it('rejects an old token issued without an expiration date', async () => {
    await expect(activate(tokenIssuedHoursAgo(13))).rejects.toThrow(
      UnauthorizedException,
    );
  });
});
