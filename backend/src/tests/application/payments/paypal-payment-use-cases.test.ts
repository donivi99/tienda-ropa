import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createOrderUseCases } from '../../../application/use-cases/orders/order-use-cases.js';
import { createPayPalPaymentUseCases } from '../../../application/use-cases/payments/paypal-payment-use-cases.js';
import { createInMemoryCacheStore } from '../../../application/use-cases/_fakes/in-memory-cache-store.js';
import { createInMemoryOrderRepository } from '../../../application/use-cases/_fakes/in-memory-order-repository.js';
import {
  createInMemoryProductRepository,
  sampleProduct,
} from '../../../application/use-cases/_fakes/in-memory-product-repository.js';
import { createFakePayPalGateway } from '../../../application/use-cases/_fakes/fake-paypal-gateway.js';

const address = {
  nombre: 'Ana',
  telefono: '600000000',
  calle: 'Calle Mayor',
  numero: '1',
  ciudad: 'Madrid',
  provincia: 'Madrid',
  codigoPostal: '28001',
};

describe('paypal payment use cases', () => {
  it('createPayPalOrder stores paypal order id on pending order', async () => {
    const products = createInMemoryProductRepository([sampleProduct({ id: 'prod-1' })]);
    const orderRepository = createInMemoryOrderRepository();
    const orders = createOrderUseCases({
      orderRepository,
      productRepository: products,
      cacheStore: createInMemoryCacheStore(),
    });
    const paypalGateway = createFakePayPalGateway();
    const paypal = createPayPalPaymentUseCases({ orders, paypalGateway });

    const created = await orders.createOrder('u1', 'u1@test.com', 'User', {
      items: [{ productId: 'prod-1', selectedSize: 'M', selectedColor: 'Negro', quantity: 1 }],
      shippingAddress: address,
      deliveryMethod: 'domicilio',
    });

    const result = await paypal.createPayPalOrder(created.id, 'u1');
    assert.ok(result.paypalOrderId || (result as { id?: string }).id);
    const order = await orders.getOrderById(created.id);
    assert.equal(order?.paymentMethod, 'paypal');
    assert.ok(order?.paypalOrderId);
  });
});
