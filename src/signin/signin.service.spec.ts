import { UnauthorizedException } from '@nestjs/common';
import { SigninService } from './signin.service';

describe('SigninService', () => {
  const user = {
    id: 'user-id',
    account_id: 'account-id',
    name: 'Ana',
    email: 'Ana@example.com',
    password: 'hash',
    role: 'admin',
    active: true,
  };
  const credentials = { email: 'ana@example.com', password: 'Senha1234' };
  const tokens = { accessToken: 'access', refreshToken: 'refresh' };
  const open = jest.fn().mockResolvedValue(tokens);
  const query = jest.fn();
  const compare = jest.fn();
  const service = new SigninService(
    { query } as never,
    { hash: async () => 'unknown-user-hash', compare },
    { open } as never,
  );

  beforeEach(() => {
    open.mockClear();
    query.mockReset().mockResolvedValue([user]);
    compare.mockReset().mockResolvedValue(true);
  });

  it('opens a session when the password matches', async () => {
    await expect(service.create(credentials)).resolves.toBe(tokens);

    expect(compare).toHaveBeenCalledWith('Senha1234', 'hash');
    expect(open).toHaveBeenCalledWith(user);
  });

  it('looks the e-mail up ignoring case', async () => {
    await service.create(credentials);

    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('lower(email) = lower($1)'),
      ['ana@example.com'],
    );
  });

  it('denies an inactive user, telling so only to who knows the password', async () => {
    query.mockResolvedValue([{ ...user, active: false }]);
    await expect(service.create(credentials)).rejects.toThrow(
      'Usuário inativo',
    );

    compare.mockResolvedValueOnce(false);
    await expect(service.create(credentials)).rejects.toThrow(
      'E-mail ou senha inválidos.',
    );
    expect(open).not.toHaveBeenCalled();
  });

  it('answers the same error for an unknown e-mail and a wrong password', async () => {
    const error = new UnauthorizedException('E-mail ou senha inválidos.');

    compare.mockResolvedValueOnce(false);
    await expect(service.create(credentials)).rejects.toThrow(error);

    query.mockResolvedValueOnce([]);
    await expect(service.create(credentials)).rejects.toThrow(error);
    // Compara mesmo sem usuario, para que o tempo de resposta seja o mesmo
    expect(compare).toHaveBeenLastCalledWith('Senha1234', 'unknown-user-hash');
    expect(open).not.toHaveBeenCalled();
  });
});
