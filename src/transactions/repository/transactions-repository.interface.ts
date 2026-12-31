import { Transaction } from '../entities/transaction.entity';

export interface TransactionsRepository {
  /** Grava todas as transacoes ou nenhuma. */
  saveAll(transactions: Transaction[]): Promise<Transaction[]>;
}
export const TRANSACTIONS_REPOSITORY = Symbol('TRANSACTIONS_REPOSITORY');
