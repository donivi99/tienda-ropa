import { createFirestoreProductIdGenerator } from '../adapters/persistence/firestore-product-id-generator.js';

const generator = createFirestoreProductIdGenerator();

export async function generateProductoId(): Promise<string> {
  return generator.nextProductoId();
}
