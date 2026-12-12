import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createOrderUseCases } from '../../../application/use-cases/orders/order-use-cases.js';
import { createPayPalPaymentUseCases } from '../../../application/use-cases/payments/paypal-payment-use-cases.js';
import { createStripePaymentUseCases } from '../../../application/use-cases/payments/stripe-payment-use-cases.js';
import { createInMemoryCacheStore } from '../../../application/use-cases/_fakes/in-memory-cache-store.js';
import { createInMemoryOrderRepository } from '../../../application/use-cases/_fakes/in-memory-order-repository.js';
import {
  createInMemoryProductRepository,
  sampleProduct,
} from '../../../application/use-cases/_fakes/in-memory-product-repository.js';
import { createFakePayPalGateway } from '../../../application/use-cases/_fakes/fake-paypal-gateway.js';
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

describe('payment use cases extra rules', () => {
  async function createPendingOrder() {
    const products = createInMemoryProductRepository([sampleProduct({ id: 'prod-1' })]);
    const orderRepository = createInMemoryOrderRepository();
    const orders = createOrderUseCases({
      orderRepository,
      productRepository: products,
      cacheStore: createInMemoryCacheStore(),
    });
    const created = await orders.createOrder('u1', 'u1@test.com', 'User', {
      items: [{ productId: 'prod-1', selectedSize: 'M', selectedColor: 'Negro', quantity: 1 }],
      shippingAddress: address,
      deliveryMethod: 'domicilio',
    });
    return { orders, created, orderRepository };
  }

  it('prepareOrderPayment fails when Stripe is not configured', async () => {
    const { orders, created } = await createPendingOrder();
    const stripe = createStripePaymentUseCases({
      orders,
      stripeGateway: createFakeStripeGateway({ configured: false }),
      paypal: {
        isConfigured: () => false,
        releasePayPalPaymentForOrder: async () => undefined,
        retryPayPalRefundForOrder: async () => 'skipped',
      },
    });
    await assert.rejects(
      () => stripe.prepareOrderPayment(created.id, 'u1'),
      /no configurados|tarjeta/i,
    );
  });


  it('confirmStripePayment fulfills when PaymentIntent succeeded', async () => {
    const { orders, created } = await createPendingOrder();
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
    assert.equal((await orders.getOrderById(created.id))?.status, 'pagado');
  });

  it('capturePayPalOrder marks the order pagado', async () => {
    const { orders, created } = await createPendingOrder();
    const paypalGateway = createFakePayPalGateway();
    const paypal = createPayPalPaymentUseCases({ orders, paypalGateway });

    const createdPaypal = await paypal.createPayPalOrder(created.id, 'u1');
    const paypalOrderId =
      createdPaypal.paypalOrderId ||
      (createdPaypal as { id?: string }).id ||
      (await orders.getOrderById(created.id))?.paypalOrderId;
    assert.ok(paypalOrderId);

    const result = await paypal.capturePayPalOrder(created.id, 'u1', paypalOrderId!);
    assert.equal(result.status, 'pagado');
  });
});
