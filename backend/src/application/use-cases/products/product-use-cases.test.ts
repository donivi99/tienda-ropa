import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createProductUseCases } from './product-use-cases.js';
import { InMemoryProductRepository } from '../_fakes/in-memory-product-repository.js';
import { FakeProductIdGenerator } from '../_fakes/fake-product-id-generator.js';
import { sampleProductInput, seedProductRecord } from '../_fakes/test-fixtures.js';

describe('product use cases', () => {
  it('create assigns productoId from generator', async () => {
    const products = new InMemoryProductRepository();
    const productIds = new FakeProductIdGenerator();
    productIds.setNextIds('PRD-TEST-01');
    const uc = createProductUseCases({ products, productIds });

    const created = await uc.createProduct(sampleProductInput(), 'admin-uid');

    assert.equal(created.productoId, 'PRD-TEST-01');
    assert.equal(created.isActive, true);
    assert.equal(created.createdBy, 'admin-uid');
  });

  it('update strips productoId via repository update path', async () => {
    const products = new InMemoryProductRepository();
    products.seed(seedProductRecord('p1', { productoId: 'PRD-ORIGINAL' }));
    const uc = createProductUseCases({
      products,
      productIds: new FakeProductIdGenerator(),
    });

    const updated = await uc.updateProduct('p1', {
      name: 'Renamed',
      productoId: 'PRD-HACK',
    } as Parameters<typeof uc.updateProduct>[1] & { productoId: string });

    assert.ok(updated);
    assert.equal(updated!.name, 'Renamed');
    assert.equal(updated!.productoId, 'PRD-ORIGINAL');

    const reloaded = await uc.getProductById('p1');
    assert.equal(reloaded?.productoId, 'PRD-ORIGINAL');
  });

  it('toggle flips isActive', async () => {
    const products = new InMemoryProductRepository();
    products.seed(seedProductRecord('p1', { isActive: true }));
    const uc = createProductUseCases({
      products,
      productIds: new FakeProductIdGenerator(),
    });

    const toggled = await uc.toggleProductActive('p1');
    assert.deepEqual(toggled, { id: 'p1', isActive: false });

    const again = await uc.toggleProductActive('p1');
    assert.deepEqual(again, { id: 'p1', isActive: true });
  });

  it('list applies activeOnly filter through repository', async () => {
    const products = new InMemoryProductRepository();
    products.seed(seedProductRecord('active', { isActive: true, price: 10 }));
    products.seed(seedProductRecord('inactive', { isActive: false, price: 20 }));
    const uc = createProductUseCases({
      products,
      productIds: new FakeProductIdGenerator(),
    });

    const all = await uc.getAllProducts();
    assert.equal(all.length, 2);

    const activeOnly = await uc.getAllProducts({ activeOnly: true });
    assert.equal(activeOnly.length, 1);
    assert.equal(activeOnly[0]?.id, 'active');
  });
});