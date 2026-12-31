import { ConflictException } from '@nestjs/common';
import { SignupService } from './signup.service';

describe('SignupService', () => {
  it('rolls back and answers with a conflict when the e-mail is taken', async () => {
    const client = { query: jest.fn(), release: jest.fn() };
    client.query.mockImplementation(async (sql: string) => {
      if (sql.startsWith('INSERT INTO users')) {
        throw { code: '23505', constraint: 'users_email_lower_idx' };
      }
      return { rows: [{ id: 'account-id', count: 0 }] };
    });
    const service = new SignupService(
      { getClient: jest.fn().mockResolvedValue(client) } as never,
      { hash: jest.fn(), compare: jest.fn() },
      { generate: jest.fn() },
    );

    await expect(
      service.create({
        companyName: 'Cantina',
        companyEmail: 'cantina@example.com',
        companyDocument: '1',
        name: 'Ana',
        email: 'ana@example.com',
        password: 'Senha1234',
      }),
    ).rejects.toThrow(new ConflictException('E-mail já cadastrado.'));

    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
  });
});
