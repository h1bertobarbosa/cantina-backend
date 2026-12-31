import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { SigninService } from './signin.service';

describe('SigninService', () => {
  const user = {
    id: 'user-id',
    account_id: 'account-id',
    name: 'Ana',
    email: 'Ana@example.com',
    password: 'hash',
    role: 'admin',
  };
  const credentials = { email: 'ana@example.com', password: 'Senha1234' };
  const jwtService = new JwtService({ secret: 'test-secret' });
  const query = jest.fn();
  const compare = jest.fn();
  const service = new SigninService(
    { query } as never,
    { hash: jest.fn(), compare },
    jwtService,
  );

  beforeEach(() => {
    query.mockReset().mockResolvedValue([user]);
    compare.mockReset().mockResolvedValue(true);
  });

  it('issues a token with the user session and without the password', async () => {
    const { accessToken } = await service.create(credentials);

    expect(compare).toHaveBeenCalledWith('Senha1234', 'hash');
    expect(await jwtService.verifyAsync(accessToken)).toEqual({
      sub: 'user-id',
      accountId: 'account-id',
      email: 'Ana@example.com',
      name: 'Ana',
      role: 'admin',
      iat: expect.any(Number),
    });
  });

  it('looks the e-mail up ignoring case', async () => {
    await service.create(credentials);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('lower(email) = lower($1)'),
      ['ana@example.com'],
    );
  });

  it('answers the same error for an unknown e-mail and a wrong password', async () => {
    const error = new UnauthorizedException('E-mail ou senha inválidos.');

    compare.mockResolvedValueOnce(false);
    await expect(service.create(credentials)).rejects.toThrow(error);

    query.mockResolvedValueOnce([]);
    await expect(service.create(credentials)).rejects.toThrow(error);
  });
});
