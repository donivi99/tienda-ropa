import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createProductUseCases } from '../../../application/use-cases/products/product-use-cases.js';
import { createFakeProductIdGenerator } from '../../../application/use-cases/_fakes/fake-product-id-generator.js';
import {
  createInMemoryProductRepository,
  sampleProduct,
} from '../../../application/use-cases/_fakes/in-memory-product-repository.js';

describe('product use cases', () => {
  it('creates product with generated productoId and active flag', async () => {
    const products = createInMemoryProductRepository();
    const uc = createProductUseCases({
      products,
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
    assert.equal(created.createdBy, 'admin-1');
  });

  it('lists only active products when activeOnly is set', async () => {
    const products = createInMemoryProductRepository([
      sampleProduct({ id: 'a', isActive: true, price: 10 }),
      sampleProduct({ id: 'b', isActive: false, price: 5 }),
    ]);
    const uc = createProductUseCases({
      products,
      productIds: createFakeProductIdGenerator(),
    });

    const list = await uc.getAllProducts({ activeOnly: true });
    assert.equal(list.length, 1);
    assert.equal(list[0].id, 'a');
  });

  it('toggles active state', async () => {
    const products = createInMemoryProductRepository([sampleProduct({ id: 'p1', isActive: true })]);
    const uc = createProductUseCases({
      products,
      productIds: createFakeProductIdGenerator(),
    });
    const result = await uc.toggleProductActive('p1');
    assert.deepEqual(result, { id: 'p1', isActive: false });
  });
});
