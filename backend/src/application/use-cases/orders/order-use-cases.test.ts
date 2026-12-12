import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SHIPPING_FEE } from '../../../domain/order/order.js';
import { createOrderUseCases } from './order-use-cases.js';
import { InMemoryProductRepository } from '../_fakes/in-memory-product-repository.js';
import { InMemoryOrderRepository } from '../_fakes/in-memory-order-repository.js';
import { InMemoryCacheStore } from '../_fakes/in-memory-cache-store.js';
import { sampleOrderInput, seedProductRecord } from '../_fakes/test-fixtures.js';

function buildOrderUseCases() {
  const products = new InMemoryProductRepository();
  const orders = new InMemoryOrderRepository(products);
  const cacheStore = new InMemoryCacheStore();
  const uc = createOrderUseCases({ orderRepository: orders, productRepository: products, cacheStore });
  return { uc, products, orders, cacheStore };
}

describe('order use cases', () => {
  it('createOrder computes subtotal, shipping fee 4.99, and total', async () => {
    const { uc, products } = buildOrderUseCases();
    products.seed(seedProductRecord('p1', { price: 20, stock: { M: 10 } }));

    const result = await uc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1', 2));

    assert.equal(result.subtotal, 40);
    assert.equal(result.shippingFee, SHIPPING_FEE);
    assert.equal(result.total, Math.round((40 + SHIPPING_FEE) * 100) / 100);
    assert.equal(result.status, 'pendiente_pago');
  });

  it('preparePendingOrderPayment syncs partial stock and recalculates totals', async () => {
    const { uc, products, orders } = buildOrderUseCases();
    products.seed(seedProductRecord('p1', { price: 10, stock: { M: 10 } }));

    const created = await uc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1', 5));
    products.seed(seedProductRecord('p1', { price: 10, stock: { M: 2 } }));

    const prepared = await uc.preparePendingOrderPayment(created.id, 'u1');

    assert.equal(prepared.adjustments.length, 1);
    assert.equal(prepared.adjustments[0]?.appliedQuantity, 2);
    assert.equal(prepared.quantitySummary.requestedTotal, 5);
    assert.equal(prepared.quantitySummary.appliedTotal, 2);
    assert.equal(prepared.order.items[0]?.quantity, 2);
    assert.equal(prepared.order.shippingFee, SHIPPING_FEE);
    assert.equal(prepared.order.total, Math.round((20 + SHIPPING_FEE) * 100) / 100);
    assert.equal(prepared.totalChanged, true);

    const stored = await orders.findById(created.id);
    assert.equal(stored?.items[0]?.quantity, 2);
  });

  it('cancelOrder marks pendiente_pago as cancelado', async () => {
    const { uc, products, cacheStore } = buildOrderUseCases();
    products.seed(seedProductRecord('p1'));
    cacheStore.clearInvalidationLog();

    const created = await uc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1'));
    const result = await uc.cancelOrder(created.id, 'u1');

    assert.deepEqual(result, {
      id: created.id,
      status: 'cancelado',
      previousStatus: 'pendiente_pago',
    });
    assert.ok(cacheStore.invalidatedPrefixes.includes('admin:'));
  });

  it('updateOrderStatusAsAdmin enforces transition rules', async () => {
    const { uc, products, orders } = buildOrderUseCases();
    products.seed(seedProductRecord('p1'));
    const created = await uc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1'));

    await assert.rejects(
      () => uc.updateOrderStatusAsAdmin(created.id, 'pagado'),
      /Transición no permitida/,
    );

    const cancelled = await uc.updateOrderStatusAsAdmin(created.id, 'cancelado');
    assert.equal(cancelled?.status, 'cancelado');

    const paidCreated = await uc.createOrder('u2', 'u2@test.com', 'User2', sampleOrderInput('p1'));
    await orders.updateStatus(paidCreated.id, 'pagado');

    const shipped = await uc.updateOrderStatusAsAdmin(paidCreated.id, 'enviado');
    assert.deepEqual(shipped, { id: paidCreated.id, status: 'enviado' });
  });

  it('fulfillPaidOrder invalidates admin cache when not already fulfilled', async () => {
    const { uc, products, orders, cacheStore } = buildOrderUseCases();
    products.seed(seedProductRecord('p1', { stock: { M: 5 } }));
    const created = await uc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1', 2));

    cacheStore.set('admin:dashboard', { totalOrders: 1 }, 60_000);
    cacheStore.clearInvalidationLog();

    const first = await uc.fulfillPaidOrder(created.id, 'pi_123', 'stripe');
    assert.equal(first.alreadyFulfilled, false);
    assert.ok(cacheStore.invalidatedPrefixes.includes('admin:'));

    cacheStore.clearInvalidationLog();
    const second = await uc.fulfillPaidOrder(created.id, 'pi_123', 'stripe');
    assert.equal(second.alreadyFulfilled, true);
    assert.equal(cacheStore.invalidatedPrefixes.length, 0);

    assert.equal(products.getStock('p1', 'M'), 3);
    const stored = await orders.findById(created.id);
    assert.equal(stored?.status, 'pagado');
  });
});