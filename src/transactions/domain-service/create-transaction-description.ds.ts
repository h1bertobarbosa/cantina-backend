import { formatBRL } from 'src/libs/src/format/format-brl';
import { Product } from 'src/products/entities/product.entity';

export default class CreateTransactionDescription {
  static execute(product: Product, quantity: number) {
    return `${quantity} x ${formatBRL(product.getPrice())} - ${product.getName()}`;
  }
}
