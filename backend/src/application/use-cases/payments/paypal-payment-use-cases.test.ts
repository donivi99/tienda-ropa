import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PaymentValidationError } from '../../../domain/payment/payment-order.js';
import { createOrderUseCases } from '../orders/order-use-cases.js';
import { createPayPalPaymentUseCases } from './paypal-payment-use-cases.js';
import { InMemoryProductRepository } from '../_fakes/in-memory-product-repository.js';
import { InMemoryOrderRepository } from '../_fakes/in-memory-order-repository.js';
import { InMemoryCacheStore } from '../_fakes/in-memory-cache-store.js';
import { FakePayPalGateway } from '../_fakes/fake-paypal-gateway.js';
import { sampleOrderInput, seedProductRecord } from '../_fakes/test-fixtures.js';

function buildPayPalPayments() {
  const products = new InMemoryProductRepository();
  const orders = new InMemoryOrderRepository(products);
  const cache = new InMemoryCacheStore();
  const orderUc = createOrderUseCases({
    orderRepository: orders,
    productRepository: products,
    cacheStore: cache,
  });
  const paypalGateway = new FakePayPalGateway();
  const paypalUc = createPayPalPaymentUseCases({ orders: orderUc, paypalGateway });
  return { orderUc, paypalUc, products, orders, paypalGateway };
}

describe('paypal payment use cases', () => {
  it('createPayPalOrder links checkout order to pending pedido', async () => {
    const { orderUc, paypalUc, products, orders } = buildPayPalPayments();
    products.seed(seedProductRecord('p1'));
    const created = await orderUc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1'));

    const result = await paypalUc.createPayPalOrder(created.id, 'u1');

    assert.ok(result.paypalOrderId);
    assert.equal(result.order.status, 'pendiente_pago');
    const stored = await orders.findById(created.id);
    assert.equal(stored?.paypalOrderId, result.paypalOrderId);
    assert.equal(stored?.paymentMethod, 'paypal');
  });

  it('capturePayPalOrder fulfills paid order when stock is available', async () => {
    const { orderUc, paypalUc, products, orders } = buildPayPalPayments();
    products.seed(seedProductRecord('p1', { stock: { M: 5 } }));
    const created = await orderUc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1', 2));
    const checkout = await paypalUc.createPayPalOrder(created.id, 'u1');

    const fulfilled = await paypalUc.capturePayPalOrder(created.id, 'u1', checkout.paypalOrderId);

    assert.equal(fulfilled.id, created.id);
    assert.equal(fulfilled.status, 'pagado');
    assert.equal(products.getStock('p1', 'M'), 3);
    const stored = await orders.findById(created.id);
    assert.equal(stored?.status, 'pagado');
    assert.ok(stored?.paypalCaptureId);
  });

  it('capturePayPalOrder refunds when stock is insufficient at fulfill', async () => {
    const { orderUc, paypalUc, products, orders, paypalGateway } = buildPayPalPayments();
    products.seed(seedProductRecord('p1', { stock: { M: 5 } }));
    const created = await orderUc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1', 3));
    const checkout = await paypalUc.createPayPalOrder(created.id, 'u1');

    products.seed(seedProductRecord('p1', { stock: { M: 0 } }));

    await assert.rejects(
      () => paypalUc.capturePayPalOrder(created.id, 'u1', checkout.paypalOrderId),
      /agotó durante el pago/,
    );

    assert.equal(paypalGateway.refundCalls.length, 1);
    const stored = await orders.findById(created.id);
    assert.equal(stored?.status, 'reembolsado');
  });

  it('capturePayPalOrder rejects non-pending pedido via assertPendingOrderForPayment', async () => {
    const { orderUc, paypalUc, products, orders } = buildPayPalPayments();
    products.seed(seedProductRecord('p1'));
    const created = await orderUc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1'));
    const checkout = await paypalUc.createPayPalOrder(created.id, 'u1');
    await orders.updateStatus(created.id, 'cancelado');

    await assert.rejects(
      () => paypalUc.capturePayPalOrder(created.id, 'u1', checkout.paypalOrderId),
      (err: unknown) => err instanceof PaymentValidationError && /pendiente de pago/.test(err.message),
    );
  });

  it('capturePayPalOrder rejects mismatched user before payment validation', async () => {
    const { orderUc, paypalUc, products } = buildPayPalPayments();
    products.seed(seedProductRecord('p1'));
    const created = await orderUc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1'));
    const checkout = await paypalUc.createPayPalOrder(created.id, 'u1');

    await assert.rejects(
      () => paypalUc.capturePayPalOrder(created.id, 'other-user', checkout.paypalOrderId),
      /Pedido no encontrado/,
    );
  });

  it('reuses linked PayPal order on second createPayPalOrder', async () => {
    const { orderUc, paypalUc, products, paypalGateway } = buildPayPalPayments();
    products.seed(seedProductRecord('p1'));
    const created = await orderUc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1'));

    const first = await paypalUc.createPayPalOrder(created.id, 'u1');
    const sizeAfterFirst = paypalGateway.orders.size;

    const second = await paypalUc.createPayPalOrder(created.id, 'u1');

    assert.equal(second.paypalOrderId, first.paypalOrderId);
    assert.equal(paypalGateway.orders.size, sizeAfterFirst);
  });
});