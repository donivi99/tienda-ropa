import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createProductUseCases } from '../../application/use-cases/products/product-use-cases.js';
import { createFakeProductIdGenerator } from '../../application/use-cases/_fakes/fake-product-id-generator.js';
import {
  createInMemoryProductRepository,
  sampleProduct,
} from '../../application/use-cases/_fakes/in-memory-product-repository.js';

describe('Application · product use cases', () => {
  // Rule: new products get a TR code, start active, and categories are normalized.
  it('creates a product with generated productoId and normalized category', async () => {
    const uc = createProductUseCases({
      products: createInMemoryProductRepository(),
      productIds: createFakeProductIdGenerator(),
    });

    const created = await uc.createProduct(
      {
        name: 'Pantalón',
        description: 'x',
        price: 30,
        category: 'pantalones-cortos',
        genero: 'mujer',
        tipo: 'corto',
        images: ['https://example.com/p.jpg'],
        sizes: ['M'],
        colors: ['Azul'],
        stock: { M: 3 },
      },
      'admin-1',
    );

    assert.equal(created.productoId, 'TR-000001');
    assert.equal(created.isActive, true);
    assert.equal(created.category, 'pantalones');
  });

  // Rule: storefront lists only active products; toggle flips visibility.
  it('lists active products only and can toggle active state', async () => {
    const products = createInMemoryProductRepository([
      sampleProduct({ id: 'a', isActive: true }),
      sampleProduct({ id: 'b', isActive: false }),
    ]);
    const uc = createProductUseCases({
      products,
      productIds: createFakeProductIdGenerator(),
    });

    assert.equal((await uc.getAllProducts({ activeOnly: true })).length, 1);
    assert.equal((await uc.toggleProductActive('a'))?.isActive, false);
  });
});
