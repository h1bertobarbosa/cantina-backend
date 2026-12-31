import { ValidationPipe } from '@nestjs/common';
import { QueryBillingDto } from './billings/dto/query-billing.dto';
import { QueryClientDto } from './clients/dto/query-client.dto';
import { QueryHistoryChargeDto } from './clients/dto/query-history-charge.dto';
import { QueryProductDto } from './products/dto/query-product.dto';
import { QuerySaleDto } from './sales/dto/query-sale.dto';
import { QueryUserDto } from './users/dto/query-user.dto';

describe.each([
  QueryBillingDto,
  QueryClientDto,
  QueryHistoryChargeDto,
  QueryProductDto,
  QuerySaleDto,
  QueryUserDto,
])('%p pagination', (metatype) => {
  const pipe = new ValidationPipe({ transform: true, whitelist: true });
  const transform = (value: unknown) =>
    pipe.transform(value, { type: 'query', metatype });

  it.each(['abc', '0', '-1', '1.5'])(
    'rejects %j as page or perPage with HTTP 400',
    async (value) => {
      await expect(transform({ page: value })).rejects.toMatchObject({
        status: 400,
      });
      await expect(transform({ perPage: value })).rejects.toMatchObject({
        status: 400,
      });
    },
  );

  it('converts valid values to numbers', async () => {
    // O frontend carrega listas de selecao com perPage=500
    expect(await transform({ page: '2', perPage: '500' })).toMatchObject({
      page: 2,
      perPage: 500,
    });
  });

  it('applies the defaults when pagination is omitted', async () => {
    expect(await transform({})).toMatchObject({ page: 1, perPage: 10 });
  });
});
