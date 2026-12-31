import { TransactionTable } from 'src/transactions/repository/pg-transactions.repository';

export default class OutputSaleDto {
  constructor(
    readonly id: string,
    readonly clientName: string,
    readonly description: string,
    readonly paymentMethod: string,
    readonly amount: number,
    readonly createdAt: Date,
    readonly updatedAt: Date,
    readonly payedAt?: Date,
    readonly purchasedAt?: Date,
    // Fatura a que a venda esta vinculada; venda vinculada so pode ser estornada, nao excluida
    readonly billingId: string | null = null,
    // O lancamento e o estorno de outro
    readonly isReversal: boolean = false,
    // O lancamento foi estornado por outro
    readonly isReversed: boolean = false,
    // O lancamento e um pagamento recebido, e nao uma venda
    readonly isPayment: boolean = false,
  ) {}

  static fromTable(row: TransactionTable): OutputSaleDto {
    return new OutputSaleDto(
      row.id,
      row.client_name,
      row.description,
      row.payment_method,
      row.amount,
      row.created_at,
      row.updated_at,
      row.payed_at,
      row.purchased_at,
      row.billing_id,
      row.is_reversal,
      row.is_reversed,
      row.is_payment,
    );
  }
}
