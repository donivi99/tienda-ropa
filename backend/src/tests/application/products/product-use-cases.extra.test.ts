import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createProductUseCases } from '../../../application/use-cases/products/product-use-cases.js';
import { createFakeProductIdGenerator } from '../../../application/use-cases/_fakes/fake-product-id-generator.js';
import {
  createInMemoryProductRepository,
  sampleProduct,
} from '../../../application/use-cases/_fakes/in-memory-product-repository.js';

describe('product use cases extra rules', () => {
  it('updates, fetches, lists by creator and deletes products', async () => {
    const products = createInMemoryProductRepository([
      sampleProduct({ id: 'p1', createdBy: 'admin-1', name: 'Old' }),
    ]);
    const uc = createProductUseCases({
      products,
      productIds: createFakeProductIdGenerator(),
    });

    const updated = await uc.updateProduct('p1', { name: 'New' });
    assert.equal(updated?.name, 'New');
    assert.equal((await uc.getProductById('p1'))?.name, 'New');

    const mine = await uc.getProductsByUser('admin-1');
    assert.equal(mine.length, 1);

    assert.equal(await uc.deleteProduct('p1'), true);
    assert.equal(await uc.getProductById('p1'), null);
  });

  it('getAllProductsAdmin returns inactive products too', async () => {
    const products = createInMemoryProductRepository([
      sampleProduct({ id: 'a', isActive: true }),
      sampleProduct({ id: 'b', isActive: false }),
    ]);
    const uc = createProductUseCases({
      products,
      productIds: createFakeProductIdGenerator(),
    });
    const all = await uc.getAllProductsAdmin();
    assert.equal(all.length, 2);
  });
});
