import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { eurosToStripeCents } from '../../../domain/pricing.js';
import { createOrderUseCases } from '../orders/order-use-cases.js';
import { createStripePaymentUseCases } from './stripe-payment-use-cases.js';
import { InMemoryProductRepository } from '../_fakes/in-memory-product-repository.js';
import { InMemoryOrderRepository } from '../_fakes/in-memory-order-repository.js';
import { InMemoryCacheStore } from '../_fakes/in-memory-cache-store.js';
import { FakeStripeGateway } from '../_fakes/fake-stripe-gateway.js';
import { sampleOrderInput, seedProductRecord } from '../_fakes/test-fixtures.js';

function buildPayments() {
  const products = new InMemoryProductRepository();
  const orders = new InMemoryOrderRepository(products);
  const cache = new InMemoryCacheStore();
  const orderUc = createOrderUseCases({
    orderRepository: orders,
    productRepository: products,
    cacheStore: cache,
  });
  const stripe = new FakeStripeGateway();
  const paypalReleaseCalls: string[] = [];
  const stripeUc = createStripePaymentUseCases({
    orders: orderUc,
    stripeGateway: stripe,
    paypal: {
      isConfigured: () => true,
      releasePayPalPaymentForOrder: async (orderId: string) => {
        paypalReleaseCalls.push(orderId);
      },
      retryPayPalRefundForOrder: async () => 'skipped' as const,
    },
  });
  return { orderUc, stripeUc, products, orders, stripe, paypalReleaseCalls };
}

describe('stripe payment use cases', () => {
  it('syncOrderPayment returns synced order and adjustments', async () => {
    const { orderUc, stripeUc, products } = buildPayments();
    products.seed(seedProductRecord('p1', { stock: { M: 3 } }));
    const created = await orderUc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1', 2));

    const synced = await stripeUc.syncOrderPayment(created.id, 'u1');

    assert.equal(synced.order.id, created.id);
    assert.equal(synced.order.status, 'pendiente_pago');
    assert.equal(synced.quantitySummary.appliedTotal, 2);
    assert.equal(synced.adjustments.length, 0);
  });

  it('createStripePaymentIntent happy path with fake gateway', async () => {
    const { orderUc, stripeUc, products, orders, stripe } = buildPayments();
    products.seed(seedProductRecord('p1'));
    const created = await orderUc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1'));

    const payment = await stripeUc.createStripePaymentIntent(created.id, 'u1');

    assert.ok(payment.clientSecret);
    assert.ok(payment.paymentIntentId);
    assert.equal(stripe.intents.size, 1);

    const intent = stripe.intents.get(payment.paymentIntentId)!;
    assert.equal(intent.amount, eurosToStripeCents(payment.order.total ?? 0));
    assert.equal(intent.metadata.orderId, created.id);
    assert.equal(intent.metadata.userId, 'u1');

    const stored = await orders.findById(created.id);
    assert.equal(stored?.stripePaymentIntentId, payment.paymentIntentId);
    assert.equal(stored?.paymentMethod, 'stripe');
  });

  it('confirmStripePayment returns pagado when order already paid', async () => {
    const { orderUc, stripeUc, products, orders, stripe } = buildPayments();
    products.seed(seedProductRecord('p1', { stock: { M: 5 } }));
    const created = await orderUc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1'));

    await stripeUc.createStripePaymentIntent(created.id, 'u1');
    const stored = await orders.findById(created.id);
    const piId = stored!.stripePaymentIntentId!;

    stripe.seedIntent({
      id: piId,
      amount: eurosToStripeCents(stored!.total),
      status: 'succeeded',
      metadata: { orderId: created.id, userId: 'u1' },
      clientSecret: 'sec',
    });

    await orderUc.fulfillPaidOrder(created.id, piId, 'stripe');

    const confirmed = await stripeUc.confirmStripePayment(created.id, 'u1');
    assert.deepEqual(confirmed, { id: created.id, status: 'pagado' });
  });

  it('releasePaymentForOrder routes paypal vs stripe', async () => {
    const { orderUc, stripeUc, products, orders, stripe, paypalReleaseCalls } = buildPayments();
    products.seed(seedProductRecord('p1'));

    const stripeOrder = await orderUc.createOrder('u1', 'u1@test.com', 'User', sampleOrderInput('p1'));
    await orderUc.setOrderPaymentIntentId(stripeOrder.id, 'u1', 'pi_release');
    stripe.seedIntent({
      id: 'pi_release',
      amount: 100,
      status: 'requires_payment_method',
      metadata: { orderId: stripeOrder.id, userId: 'u1' },
      clientSecret: 'sec',
    });

    await stripeUc.releasePaymentForOrder(stripeOrder.id);
    assert.ok(stripe.canceled.has('pi_release'));
    assert.equal(paypalReleaseCalls.length, 0);

    const paypalOrder = await orderUc.createOrder('u2', 'u2@test.com', 'User2', sampleOrderInput('p1'));
    await orders.updateOrderFields(paypalOrder.id, {
      paypalOrderId: 'PAYPAL-1',
      paymentMethod: 'paypal',
    });

    await stripeUc.releasePaymentForOrder(paypalOrder.id);
    assert.deepEqual(paypalReleaseCalls, [paypalOrder.id]);
  });
});