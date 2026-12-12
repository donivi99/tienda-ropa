import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SHIPPING_FEE } from '../../../domain/order/order.js';
import { createOrderUseCases } from '../../../application/use-cases/orders/order-use-cases.js';
import { createInMemoryCacheStore } from '../../../application/use-cases/_fakes/in-memory-cache-store.js';
import { createInMemoryOrderRepository } from '../../../application/use-cases/_fakes/in-memory-order-repository.js';
import {
  createInMemoryProductRepository,
  sampleProduct,
} from '../../../application/use-cases/_fakes/in-memory-product-repository.js';

const address = {
  nombre: 'Ana',
  telefono: '600000000',
  calle: 'Calle Mayor',
  numero: '1',
  ciudad: 'Madrid',
  provincia: 'Madrid',
  codigoPostal: '28001',
};

describe('order use cases', () => {
  it('createOrder resolves prices, applies shipping fee and pending status', async () => {
    const products = createInMemoryProductRepository([
      sampleProduct({ id: 'prod-1', price: 20, discountPercent: 0, stock: { M: 10 } }),
    ]);
    const orders = createInMemoryOrderRepository();
    const uc = createOrderUseCases({
      orderRepository: orders,
      productRepository: products,
      cacheStore: createInMemoryCacheStore(),
    });

    const created = await uc.createOrder('u1', 'u1@test.com', 'User', {
      items: [{ productId: 'prod-1', selectedSize: 'M', selectedColor: 'Negro', quantity: 2 }],
      shippingAddress: address,
      deliveryMethod: 'domicilio',
    });

    assert.equal(created.status, 'pendiente_pago');
    assert.equal(created.subtotal, 40);
    assert.equal(created.shippingFee, SHIPPING_FEE);
    assert.equal(created.total, Math.round((40 + SHIPPING_FEE) * 100) / 100);
  });

  it('preparePendingOrderPayment reduces quantity when stock shrank', async () => {
    const products = createInMemoryProductRepository([
      sampleProduct({ id: 'prod-1', stock: { M: 1 } }),
    ]);
    const orders = createInMemoryOrderRepository();
    const uc = createOrderUseCases({
      orderRepository: orders,
      productRepository: products,
      cacheStore: createInMemoryCacheStore(),
    });

    // seed order with higher qty baseline
    const created = await uc.createOrder('u1', 'u1@test.com', 'User', {
      items: [{ productId: 'prod-1', selectedSize: 'M', selectedColor: 'Negro', quantity: 1 }],
      shippingAddress: address,
      deliveryMethod: 'domicilio',
    });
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

  it('updateOrderStatusAsAdmin rejects illegal transitions', async () => {
    const products = createInMemoryProductRepository([sampleProduct()]);
    const orders = createInMemoryOrderRepository();
    const uc = createOrderUseCases({
      orderRepository: orders,
      productRepository: products,
      cacheStore: createInMemoryCacheStore(),
    });
    const created = await uc.createOrder('u1', 'u1@test.com', 'User', {
      items: [{ productId: 'prod-1', selectedSize: 'M', selectedColor: 'Negro', quantity: 1 }],
      shippingAddress: address,
      deliveryMethod: 'domicilio',
    });

    await assert.rejects(
      () => uc.updateOrderStatusAsAdmin(created.id, 'pagado'),
      /Transición no permitida/,
    );
  });

  it('cancelOrder cancels pending payment order', async () => {
    const products = createInMemoryProductRepository([sampleProduct()]);
    const orders = createInMemoryOrderRepository();
    const uc = createOrderUseCases({
      orderRepository: orders,
      productRepository: products,
      cacheStore: createInMemoryCacheStore(),
    });
    const created = await uc.createOrder('u1', 'u1@test.com', 'User', {
      items: [{ productId: 'prod-1', selectedSize: 'M', selectedColor: 'Negro', quantity: 1 }],
      shippingAddress: address,
      deliveryMethod: 'domicilio',
    });
    const result = await uc.cancelOrder(created.id, 'u1');
    assert.equal(result?.status, 'cancelado');
    assert.equal(result?.previousStatus, 'pendiente_pago');
  });
});
