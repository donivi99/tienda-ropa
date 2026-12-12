import { formatProductoId } from '../../../domain/product/producto-id.js';
import type { ProductIdGenerator } from '../../ports/product-id-generator.js';

export function createFakeProductIdGenerator(start = 0): ProductIdGenerator {
  let seq = start;
  return {
    async nextProductoId() {
      seq += 1;
      return formatProductoId(seq);
    },
  };
}
