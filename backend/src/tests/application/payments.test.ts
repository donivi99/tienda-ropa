import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createOrderUseCases } from '../../application/use-cases/orders/order-use-cases.js';
import { createPayPalPaymentUseCases } from '../../application/use-cases/payments/paypal-payment-use-cases.js';
import { createStripePaymentUseCases } from '../../application/use-cases/payments/stripe-payment-use-cases.js';
import { createInMemoryCacheStore } from '../../application/use-cases/_fakes/in-memory-cache-store.js';
import { createInMemoryOrderRepository } from '../../application/use-cases/_fakes/in-memory-order-repository.js';
import {
  createInMemoryProductRepository,
  sampleProduct,
} from '../../application/use-cases/_fakes/in-memory-product-repository.js';
import { createFakePayPalGateway } from '../../application/use-cases/_fakes/fake-paypal-gateway.js';
import { createFakeStripeGateway } from '../../application/use-cases/_fakes/fake-stripe-gateway.js';
import { pendingOrderInput } from '../_helpers/fixtures.js';

async function pendingOrder() {
  const products = createInMemoryProductRepository([sampleProduct({ id: 'prod-1' })]);
  const orderRepository = createInMemoryOrderRepository();
  const orders = createOrderUseCases({
    orderRepository,
    productRepository: products,
    cacheStore: createInMemoryCacheStore(),
  });
  const created = await orders.createOrder(
    'u1',
    'u1@test.com',
    'User',
    pendingOrderInput(),
  );
  return { orders, created };
}

describe('Application · payment use cases', () => {
  // Flow: Stripe PI is created and stored on the pending order.
  it('links a Stripe PaymentIntent to the pending order', async () => {
    const { orders, created } = await pendingOrder();
    const stripe = createStripePaymentUseCases({
      orders,
      stripeGateway: createFakeStripeGateway(),
      paypal: {
        isConfigured: () => false,
        releasePayPalPaymentForOrder: async () => undefined,
        retryPayPalRefundForOrder: async () => 'skipped',
      },
    });

    const result = await stripe.createStripePaymentIntent(created.id, 'u1');
    const order = await orders.getOrderById(created.id);
    assert.ok(result.paymentIntentId);
    assert.equal(order?.paymentMethod, 'stripe');
    assert.equal(order?.stripePaymentIntentId, result.paymentIntentId);
  });

  // Flow: confirming after a successful PI marks the order paid.
  it('marks the order pagado when Stripe payment is confirmed', async () => {
    const { orders, created } = await pendingOrder();
    const stripeGateway = createFakeStripeGateway();
    const stripe = createStripePaymentUseCases({
      orders,
      stripeGateway,
      paypal: {
        isConfigured: () => false,
        releasePayPalPaymentForOrder: async () => undefined,
        retryPayPalRefundForOrder: async () => 'skipped',
      },
    });

    const payment = await stripe.createStripePaymentIntent(created.id, 'u1');
    const pi = stripeGateway.intents.get(payment.paymentIntentId)!;
    stripeGateway.intents.set(payment.paymentIntentId, { ...pi, status: 'succeeded' });

    const result = await stripe.confirmStripePayment(created.id, 'u1');
    assert.equal(result.status, 'pagado');
  });

  // Flow: PayPal checkout stores the external order id for later capture.
  it('stores the PayPal order id on the pending shop order', async () => {
    const { orders, created } = await pendingOrder();
    const paypal = createPayPalPaymentUseCases({
      orders,
      paypalGateway: createFakePayPalGateway(),
    });

    await paypal.createPayPalOrder(created.id, 'u1');
    const order = await orders.getOrderById(created.id);
    assert.equal(order?.paymentMethod, 'paypal');
    assert.ok(order?.paypalOrderId);
  });
});
