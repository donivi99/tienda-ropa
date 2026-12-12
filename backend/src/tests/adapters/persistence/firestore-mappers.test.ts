import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  docToOrder,
  sortOrdersByCreatedAtDesc,
} from '../../../adapters/persistence/firestore-order-repository.js';
import { mapDocToProduct } from '../../../adapters/persistence/firestore-product-repository.js';

describe('adapters firestore mappers', () => {
  it('docToOrder copies document fields onto OrderRecord with id', () => {
    const order = docToOrder('o1', {
      userId: 'u1',
      status: 'pendiente_pago',
      total: 10,
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    assert.equal(order.id, 'o1');
    assert.equal(order.userId, 'u1');
    assert.equal(order.status, 'pendiente_pago');
    assert.equal(order.total, 10);
  });

  it('sortOrdersByCreatedAtDesc orders newest first', () => {
    const sorted = sortOrdersByCreatedAtDesc([
      { id: 'a', createdAt: '2026-01-01T00:00:00.000Z' },
      { id: 'b', createdAt: '2026-02-01T00:00:00.000Z' },
      { id: 'c', createdAt: '2025-12-01T00:00:00.000Z' },
    ]);
    assert.deepEqual(sorted.map((o) => o.id), ['b', 'a', 'c']);
  });

  it('mapDocToProduct maps snapshot id and data', () => {
    const product = mapDocToProduct({
      id: 'p1',
      data: () => ({ name: 'Camiseta', price: 20, category: 'camisetas' }),
    });
    assert.equal(product.id, 'p1');
    assert.equal(product.name, 'Camiseta');
    assert.equal(product.price, 20);
  });
});
