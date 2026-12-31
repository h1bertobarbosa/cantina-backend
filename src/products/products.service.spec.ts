import { ConflictException, NotFoundException } from '@nestjs/common';
import { ProductsService } from './products.service';

describe('ProductsService remove', () => {
  const input = { id: 'product-id', accountId: 'account-id' };

  let postgres: { query: jest.Mock };
  let service: ProductsService;

  beforeEach(() => {
    postgres = { query: jest.fn() };
    service = new ProductsService(postgres as never, { generate: jest.fn() });
  });

  it('deletes the product scoped by account', async () => {
    postgres.query.mockResolvedValueOnce([]);

    await service.remove(input);

    expect(postgres.query).toHaveBeenCalledWith(
      'DELETE FROM products WHERE id = $1 AND account_id = $2',
      ['product-id', 'account-id'],
    );
  });

  it.each(['23001', '23503'])(
    'rejects with a conflict when the product has linked records (%s)',
    async (code) => {
      postgres.query.mockRejectedValueOnce({ code });

      await expect(service.remove(input)).rejects.toThrow(
        new ConflictException(
          'O produto possui vendas vinculadas e não pode ser excluído.',
        ),
      );
    },
  );

  it('propagates other database errors', async () => {
    const error = new Error('connection lost');
    postgres.query.mockRejectedValueOnce(error);

    await expect(service.remove(input)).rejects.toBe(error);
  });
});

describe('ProductsService update', () => {
  const row = {
    id: 'product-id',
    account_id: 'account-id',
    name: 'Suco',
    price: 6,
    created_at: new Date('2026-01-01T00:00:00Z'),
    updated_at: new Date('2026-01-02T00:00:00Z'),
  };

  let postgres: { query: jest.Mock };
  let service: ProductsService;

  beforeEach(() => {
    postgres = { query: jest.fn() };
    service = new ProductsService(postgres as never, { generate: jest.fn() });
  });

  it('keeps the current value of omitted fields', async () => {
    postgres.query.mockResolvedValueOnce([row]);

    const output = await service.update({
      id: 'product-id',
      accountId: 'account-id',
      price: 6,
    });

    const [sql, params] = postgres.query.mock.calls[0];
    expect(sql).toContain('name = COALESCE($1, name)');
    expect(sql).toContain('price = COALESCE($2, price)');
    expect(params).toEqual([
      undefined,
      6,
      expect.any(Date),
      'product-id',
      'account-id',
    ]);
    expect(output).toMatchObject({ id: 'product-id', name: 'Suco', price: 6 });
  });

  it('rejects a product that does not exist in the account', async () => {
    postgres.query.mockResolvedValueOnce([]);

    await expect(
      service.update({ id: 'other', accountId: 'account-id', name: 'X' }),
    ).rejects.toThrow(new NotFoundException('Produto não encontrado.'));
  });
});
