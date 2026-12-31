import { Transaction } from '../entities/transaction.entity';

export interface TransactionsRepository {
  save(transaction: Transaction): Promise<Transaction>;
  /** Grava todas as transacoes ou nenhuma. */
  saveAll(transactions: Transaction[]): Promise<Transaction[]>;
}
export const TRANSACTIONS_REPOSITORY = Symbol('TRANSACTIONS_REPOSITORY');
