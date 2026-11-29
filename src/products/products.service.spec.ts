import { ConflictException } from '@nestjs/common';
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
          'O produto possui vendas vinculadas e nao pode ser excluido.',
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
