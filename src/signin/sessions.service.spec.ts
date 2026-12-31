import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'node:crypto';
import { SessionsService } from './sessions.service';

describe('SessionsService', () => {
  const sessionId = '00000000-0000-7000-8000-000000000001';
  const hashOf = (value: string) =>
    createHash('sha256').update(value).digest('hex');
  const current = 'a'.repeat(64);
  const previous = 'b'.repeat(64);
  const user = {
    id: 'user-id',
    account_id: 'account-id',
    name: 'Ana',
    email: 'ana@example.com',
    role: 'admin',
  };
  const jwtService = new JwtService({ secret: 'test-secret' });
  const query = jest.fn();
  const clientQuery = jest.fn();
  const service = new SessionsService(
    {
      query,
      withTransaction: (operation: (client: unknown) => unknown) =>
        operation({ query: clientQuery }),
    } as never,
    jwtService,
    { generate: () => sessionId },
  );
  const stored = (overrides = {}) =>
    clientQuery.mockResolvedValueOnce({
      rows: [
        {
          ...user,
          token_hash: hashOf(current),
          previous_token_hash: hashOf(previous),
          rotated_at: new Date(),
          expires_at: new Date(Date.now() + 60_000),
          ...overrides,
        },
      ],
    });
  const lastStatement = () => clientQuery.mock.calls.at(-1)[0];

  beforeEach(() => {
    query.mockReset().mockResolvedValue([]);
    clientQuery.mockReset();
  });

  it('stores only the hash of the refresh token', async () => {
    const tokens = await service.open(user as never);

    const [id, secret] = tokens.refreshToken.split('.');
    expect(id).toBe(sessionId);
    const params = query.mock.calls.at(-1)[1];
    expect(params).toContain(hashOf(secret));
    expect(params).not.toContain(secret);
    expect(await jwtService.verifyAsync(tokens.accessToken)).toEqual({
      sub: 'user-id',
      sid: sessionId,
      accountId: 'account-id',
      email: 'ana@example.com',
      name: 'Ana',
      role: 'admin',
      iat: expect.any(Number),
    });
  });

  it('replaces the refresh token on every use', async () => {
    stored();

    const { refreshToken } = await service.refresh(`${sessionId}.${current}`);

    const secret = refreshToken.split('.')[1];
    expect(secret).not.toBe(current);
    expect(lastStatement()).toContain('UPDATE user_sessions');
    expect(clientQuery.mock.calls.at(-1)[1].slice(0, 2)).toEqual([
      hashOf(secret),
      hashOf(current),
    ]);
  });

  it('tolerates another tab that has just used the same token', async () => {
    stored();

    const tokens = await service.refresh(`${sessionId}.${previous}`);

    expect(tokens.accessToken).toBeDefined();
    expect(tokens.refreshToken).toBeUndefined();
    expect(clientQuery).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      'an already used token',
      previous,
      { rotated_at: new Date(Date.now() - 11_000) },
    ],
    ['an unknown token', 'c'.repeat(64), {}],
    ['an expired session', current, { expires_at: new Date(Date.now() - 1) }],
  ])('ends the session on %s', async (_, secret, overrides) => {
    stored(overrides);

    await expect(service.refresh(`${sessionId}.${secret}`)).rejects.toThrow(
      UnauthorizedException,
    );
    expect(lastStatement()).toContain('DELETE FROM user_sessions');
  });

  it.each([undefined, '', 'abc', `${sessionId}.`])(
    'rejects %p without querying',
    async (token) => {
      await expect(service.refresh(token)).rejects.toThrow(
        UnauthorizedException,
      );
      await service.close(token);
      expect(clientQuery).not.toHaveBeenCalled();
      expect(query).not.toHaveBeenCalled();
    },
  );
});
