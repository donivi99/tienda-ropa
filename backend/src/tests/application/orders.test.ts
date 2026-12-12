import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SHIPPING_FEE } from '../../domain/order/order.js';
import { createOrderUseCases } from '../../application/use-cases/orders/order-use-cases.js';
import { createInMemoryCacheStore } from '../../application/use-cases/_fakes/in-memory-cache-store.js';
import { createInMemoryOrderRepository } from '../../application/use-cases/_fakes/in-memory-order-repository.js';
import {
  createInMemoryProductRepository,
  sampleProduct,
} from '../../application/use-cases/_fakes/in-memory-product-repository.js';
import { pendingOrderInput } from '../_helpers/fixtures.js';

function buildOrders(stock = 10) {
  const products = createInMemoryProductRepository([
    sampleProduct({ id: 'prod-1', price: 20, stock: { M: stock, L: 5 } }),
  ]);
  const orders = createInMemoryOrderRepository();
  const uc = createOrderUseCases({
    orderRepository: orders,
    productRepository: products,
    cacheStore: createInMemoryCacheStore(),
  });
  return { uc, orders, products };
}

describe('Application · order use cases', () => {
  // Flow: checkout creates a pending order priced on the server.
  it('creates a pending order with server prices and shipping fee', async () => {
    const { uc } = buildOrders();
    const created = await uc.createOrder('u1', 'u1@test.com', 'User', {
      ...pendingOrderInput(),
      items: [{ productId: 'prod-1', selectedSize: 'M', selectedColor: 'Negro', quantity: 2 }],
    });

    assert.equal(created.status, 'pendiente_pago');
    assert.equal(created.subtotal, 40);
    assert.equal(created.shippingFee, SHIPPING_FEE);
  });

  // Flow: before paying, stock may shrink — quantities are reduced, not oversold.
  it('shrinks line quantities when stock fell before payment', async () => {
    const { uc, orders } = buildOrders(1);
    const created = await uc.createOrder('u1', 'u1@test.com', 'User', pendingOrderInput());
    await orders.updateOrderFields(created.id, {
      itemsAtCreation: [
        {
          productId: 'prod-1',
          name: 'Camiseta',
          price: 20,
          selectedSize: 'M',
          selectedColor: 'Negro',
          quantity: 5,
          image: '',
        },
      ],
      items: [
        {
          productId: 'prod-1',
          name: 'Camiseta',
          price: 20,
          selectedSize: 'M',
          selectedColor: 'Negro',
          quantity: 5,
          image: '',
        },
      ],
    });

    const prepared = await uc.preparePendingOrderPayment(created.id, 'u1');
    assert.equal(prepared.order.items[0].quantity, 1);
    assert.equal(prepared.quantitySummary.requestedTotal, 5);
    assert.equal(prepared.quantitySummary.appliedTotal, 1);
  });

  // Rule: admin cannot jump pendiente_pago → pagado (payment use cases do).
  it('rejects illegal admin status transitions', async () => {
    const { uc } = buildOrders();
    const created = await uc.createOrder('u1', 'u1@test.com', 'User', pendingOrderInput());
    await assert.rejects(
      () => uc.updateOrderStatusAsAdmin(created.id, 'pagado'),
      /Transición no permitida/,
    );
  });

  // Flow: buyer may cancel while still unpaid.
  it('cancels a pending payment order for its owner', async () => {
    const { uc } = buildOrders();
    const created = await uc.createOrder('u1', 'u1@test.com', 'User', pendingOrderInput());
    const result = await uc.cancelOrder(created.id, 'u1');
    assert.equal(result?.status, 'cancelado');
    assert.equal(result?.previousStatus, 'pendiente_pago');
  });
});
