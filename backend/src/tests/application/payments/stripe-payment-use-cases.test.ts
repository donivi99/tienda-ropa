import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createOrderUseCases } from '../../../application/use-cases/orders/order-use-cases.js';
import { createStripePaymentUseCases } from '../../../application/use-cases/payments/stripe-payment-use-cases.js';
import { createInMemoryCacheStore } from '../../../application/use-cases/_fakes/in-memory-cache-store.js';
import { createInMemoryOrderRepository } from '../../../application/use-cases/_fakes/in-memory-order-repository.js';
import {
  createInMemoryProductRepository,
  sampleProduct,
} from '../../../application/use-cases/_fakes/in-memory-product-repository.js';
import { createFakeStripeGateway } from '../../../application/use-cases/_fakes/fake-stripe-gateway.js';

const address = {
  nombre: 'Ana',
  telefono: '600000000',
  calle: 'Calle Mayor',
  numero: '1',
  ciudad: 'Madrid',
  provincia: 'Madrid',
  codigoPostal: '28001',
};

describe('stripe payment use cases', () => {
  async function setup() {
    const products = createInMemoryProductRepository([sampleProduct({ id: 'prod-1' })]);
    const orderRepository = createInMemoryOrderRepository();
    const orders = createOrderUseCases({
      orderRepository,
      productRepository: products,
      cacheStore: createInMemoryCacheStore(),
    });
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
    const created = await orders.createOrder('u1', 'u1@test.com', 'User', {
      items: [{ productId: 'prod-1', selectedSize: 'M', selectedColor: 'Negro', quantity: 1 }],
      shippingAddress: address,
      deliveryMethod: 'domicilio',
    });
    return { orders, stripe, stripeGateway, created };
  }

  it('createStripePaymentIntent links a PaymentIntent to the pending order', async () => {
    const { stripe, created, orders } = await setup();
    const result = await stripe.createStripePaymentIntent(created.id, 'u1');
    assert.ok(result.clientSecret);
    assert.ok(result.paymentIntentId);
    const order = await orders.getOrderById(created.id);
    assert.equal(order?.stripePaymentIntentId, result.paymentIntentId);
    assert.equal(order?.paymentMethod, 'stripe');
  });

  it('confirmStripePayment returns pagado when already fulfilled', async () => {
    const { stripe, created, orders } = await setup();
    await orders.fulfillPaidOrder(created.id, 'pi_done', 'stripe');
    const result = await stripe.confirmStripePayment(created.id, 'u1');
    assert.equal(result.status, 'pagado');
  });

  it('syncOrderPayment returns order without creating a PI', async () => {
    const { stripe, created } = await setup();
    const synced = await stripe.syncOrderPayment(created.id, 'u1');
    assert.equal(synced.order.id, created.id);
    assert.equal(synced.order.status, 'pendiente_pago');
  });
});
