import { BadRequestException, ConflictException } from '@nestjs/common';
import { SignupService } from './signup.service';

const signup = {
  inviteToken: 'codigo',
  companyName: 'Cantina',
  companyEmail: 'cantina@example.com',
  companyDocument: '1',
  name: 'Ana',
  email: 'ana@example.com',
  password: 'Senha1234',
};

describe('SignupService', () => {
  const client = { query: jest.fn() };
  const invites = { lock: jest.fn(), markAsUsed: jest.fn() };
  const service = new SignupService(
    { withTransaction: (operation) => operation(client) } as never,
    { hash: jest.fn(), compare: jest.fn() },
    { generate: jest.fn() },
    invites as never,
  );
  const inserts = () =>
    client.query.mock.calls.filter(([sql]) => sql.startsWith('INSERT'));

  beforeEach(() => {
    jest.resetAllMocks();
    invites.lock.mockResolvedValue('invite-id');
    client.query.mockResolvedValue({ rows: [{ id: 'new-id', count: 0 }] });
  });

  it('creates the account and the admin, and uses the invite', async () => {
    await service.create(signup);

    expect(invites.lock).toHaveBeenCalledWith(client, 'codigo');
    expect(inserts()).toHaveLength(2);
    expect(inserts()[1][1]).toContain('admin');
    expect(invites.markAsUsed).toHaveBeenCalledWith(
      client,
      'invite-id',
      'new-id',
    );
  });

  it('creates nothing without a valid invite', async () => {
    invites.lock.mockRejectedValue(new BadRequestException('convite'));

    await expect(service.create(signup)).rejects.toThrow('convite');
    expect(client.query).not.toHaveBeenCalled();
  });

  it('keeps the invite when the company name is taken', async () => {
    client.query.mockResolvedValue({ rows: [{ count: 1 }] });

    await expect(service.create(signup)).rejects.toThrow(BadRequestException);
    expect(inserts()).toHaveLength(0);
    expect(invites.markAsUsed).not.toHaveBeenCalled();
  });

  it('answers with a conflict when the e-mail is taken', async () => {
    client.query.mockImplementation(async (sql: string) => {
      if (sql.startsWith('INSERT INTO users')) {
        throw { code: '23505', constraint: 'users_email_lower_idx' };
      }
      return { rows: [{ id: 'account-id', count: 0 }] };
    });

    await expect(service.create(signup)).rejects.toThrow(
      new ConflictException('E-mail já cadastrado.'),
    );
    expect(invites.markAsUsed).not.toHaveBeenCalled();
  });
});
