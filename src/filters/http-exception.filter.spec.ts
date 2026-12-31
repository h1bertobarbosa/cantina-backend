import { ArgumentsHost, ConflictException } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';

describe('Billing conflict responses', () => {
  it('preserves the active billing id so the client can open the existing billing', () => {
    const json = jest.fn();
    const response = { status: jest.fn().mockReturnValue({ json }) };
    const host = {
      switchToHttp: () => ({
        getResponse: () => response,
        getRequest: () => ({ url: '/billings', method: 'POST' }),
      }),
    };
    new HttpExceptionFilter({ log: jest.fn() } as never).catch(
      new ConflictException({
        message: 'O cliente já possui uma fatura ativa.',
        activeBillingId: 'active-id',
      }),
      host as unknown as ArgumentsHost,
    );
    expect(response.status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 409,
        message: 'O cliente já possui uma fatura ativa.',
        activeBillingId: 'active-id',
      }),
    );
  });
});
