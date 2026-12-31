import { ConflictException } from '@nestjs/common';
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

      await expect(service[method](dto)).rejects.toThrow(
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
