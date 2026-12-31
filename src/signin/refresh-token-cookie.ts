import { CookieOptions, Request, Response } from 'express';

export const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

const COOKIE_NAME = 'refreshToken';

const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  path: '/auth',
});

export function readRefreshToken(request: Request): string | undefined {
  return request.headers.cookie?.match(
    new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`),
  )?.[1];
}

export function writeRefreshToken(response: Response, refreshToken?: string) {
  if (refreshToken) {
    response.cookie(COOKIE_NAME, refreshToken, {
      ...cookieOptions(),
      maxAge: SESSION_DURATION_MS,
    });
  }
}

export function clearRefreshToken(response: Response) {
  response.clearCookie(COOKIE_NAME, cookieOptions());
}
