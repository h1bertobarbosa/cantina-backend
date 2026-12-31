import { ConflictException, ForbiddenException } from '@nestjs/common';
import { UsersService } from './users.service';

describe('UsersService duplicated e-mail', () => {
  const dto = {
    id: 'user-id',
    accountId: 'account-id',
    name: 'Ana',
    email: 'ana@example.com',
    password: 'Senha1234',
  };

  let postgres: { query: jest.Mock };
  let service: UsersService;

  beforeEach(() => {
    postgres = { query: jest.fn() };
    service = new UsersService(
      postgres as never,
      { hash: jest.fn(), compare: jest.fn() },
      { generate: jest.fn() },
    );
  });

  it.each(['create', 'update'] as const)(
    'answers %s with a conflict',
    async (method) => {
      postgres.query.mockRejectedValueOnce({ code: '23505' });

      await expect(service[method](dto, dto.id)).rejects.toThrow(
        new ConflictException('E-mail já cadastrado.'),
      );
    },
  );

  it('propagates other database errors', async () => {
    const error = new Error('connection lost');
    postgres.query.mockRejectedValueOnce(error);

    await expect(service.create(dto)).rejects.toBe(error);
  });
});

describe('UsersService roles', () => {
  const target = { id: 'user-id', accountId: 'account-id' };
  const query = jest.fn();
  const service = new UsersService(
    { query } as never,
    { hash: jest.fn(), compare: jest.fn() },
    { generate: jest.fn() },
  );

  beforeEach(() => query.mockReset().mockResolvedValue([{ role: 'auditor' }]));

  it('creates operators by default', async () => {
    await service.create({
      accountId: 'account-id',
      name: 'Ana',
      email: 'ana@example.com',
      password: 'Senha1234',
    });

    expect(query.mock.calls[0][1].at(-1)).toBe('operator');
  });

  it('does not let users change their own role', async () => {
    await expect(
      service.update({ ...target, role: 'operator' }, target.id),
    ).rejects.toThrow('próprio perfil');
    expect(query).not.toHaveBeenCalled();
  });

  it.each([
    ['update', () => service.update({ ...target, name: 'Ana' }, 'admin-id')],
    [
      'updatePassword',
      () =>
        service.updatePassword(
          { ...target, password: 'Senha1234', passwordConfirm: 'Senha1234' },
          { sub: 'admin-id', sid: 'admin-session' },
        ),
    ],
    ['remove', () => service.remove({ ...target, currentUserId: 'admin-id' })],
    [
      'updateStatus',
      () =>
        service.updateStatus({
          ...target,
          currentUserId: 'admin-id',
          active: false,
        }),
    ],
  ])('does not let others %s an auditor', async (_, change) => {
    await expect(change()).rejects.toBeInstanceOf(ForbiddenException);
    expect(query).toHaveBeenCalledTimes(1);
  });
});

describe('UsersService password change', () => {
  it('ends the other sessions and keeps the current one', async () => {
    const query = jest.fn().mockResolvedValue({
      rows: [{ id: 'user-id', account_id: 'account-id' }],
    });
    const service = new UsersService(
      {
        withTransaction: (operation: (client: unknown) => unknown) =>
          operation({ query }),
      } as never,
      { hash: jest.fn(), compare: jest.fn() },
      { generate: jest.fn() },
    );

    await service.updatePassword(
      {
        id: 'user-id',
        accountId: 'account-id',
        password: 'Senha1234',
        passwordConfirm: 'Senha1234',
      },
      { sub: 'user-id', sid: 'session-id' },
    );

    expect(query).toHaveBeenLastCalledWith(
      expect.stringContaining('DELETE FROM user_sessions'),
      ['user-id', 'session-id'],
    );
  });
});

describe('UsersService status', () => {
  const input = {
    id: 'user-id',
    accountId: 'account-id',
    currentUserId: 'admin-id',
  };
  const clientQuery = jest.fn();
  const service = new UsersService(
    {
      query: jest.fn().mockResolvedValue([{ role: 'operator' }]),
      withTransaction: (operation: (client: unknown) => unknown) =>
        operation({ query: clientQuery }),
    } as never,
    { hash: jest.fn(), compare: jest.fn() },
    { generate: jest.fn() },
  );

  beforeEach(() => clientQuery.mockReset());

  it('ends every session when deactivating', async () => {
    clientQuery.mockResolvedValue({ rows: [{ id: 'user-id', active: false }] });

    const user = await service.updateStatus({ ...input, active: false });

    expect(user.active).toBe(false);
    expect(clientQuery).toHaveBeenLastCalledWith(
      'DELETE FROM user_sessions WHERE user_id = $1',
      ['user-id'],
    );
  });

  it('only updates the user when activating', async () => {
    clientQuery.mockResolvedValue({ rows: [{ id: 'user-id', active: true }] });

    await service.updateStatus({ ...input, active: true });

    expect(clientQuery).toHaveBeenCalledTimes(1);
  });

  it('does not let users deactivate themselves', async () => {
    await expect(
      service.updateStatus({ ...input, id: 'admin-id', active: false }),
    ).rejects.toThrow('próprio usuário');
    expect(clientQuery).not.toHaveBeenCalled();
  });

  it('answers 404 for a user of another account', async () => {
    clientQuery.mockResolvedValue({ rows: [] });

    await expect(
      service.updateStatus({ ...input, active: false }),
    ).rejects.toThrow('Usuário não encontrado.');
    expect(clientQuery).toHaveBeenCalledTimes(1);
  });
});
