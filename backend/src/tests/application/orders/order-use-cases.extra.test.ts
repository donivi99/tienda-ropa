import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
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

function setup(products = [sampleProduct({ id: 'prod-1', stock: { M: 5 } })]) {
  const productRepository = createInMemoryProductRepository(products);
  const orderRepository = createInMemoryOrderRepository();
  const cacheStore = createInMemoryCacheStore();
  const uc = createOrderUseCases({ orderRepository, productRepository, cacheStore });
  return { uc, orderRepository, productRepository, cacheStore };
}

describe('order use cases extra rules', () => {
  it('createOrder rejects missing products', async () => {
    const { uc } = setup([]);
    await assert.rejects(
      () =>
        uc.createOrder('u1', 'u1@test.com', 'User', {
          items: [{ productId: 'missing', selectedSize: 'M', selectedColor: 'Negro', quantity: 1 }],
          shippingAddress: address,
          deliveryMethod: 'domicilio',
        }),
      /Producto no encontrado|no encontrad/i,
    );
  });

  it('getOrderById enforces ownership unless admin path omits userId', async () => {
    const { uc } = setup();
    const created = await uc.createOrder('u1', 'u1@test.com', 'User', {
      items: [{ productId: 'prod-1', selectedSize: 'M', selectedColor: 'Negro', quantity: 1 }],
      shippingAddress: address,
      deliveryMethod: 'domicilio',
    });

    assert.equal((await uc.getOrderById(created.id, 'u1'))?.id, created.id);
    assert.equal(await uc.getOrderById(created.id, 'other'), null);
    assert.equal((await uc.getOrderById(created.id))?.id, created.id);
  });

  it('updateOrderStatusAsAdmin allows pagado → enviado', async () => {
    const { uc, orderRepository } = setup();
    const created = await uc.createOrder('u1', 'u1@test.com', 'User', {
      items: [{ productId: 'prod-1', selectedSize: 'M', selectedColor: 'Negro', quantity: 1 }],
      shippingAddress: address,
      deliveryMethod: 'domicilio',
    });
    await orderRepository.updateOrderFields(created.id, { status: 'pagado' });
    const updated = await uc.updateOrderStatusAsAdmin(created.id, 'enviado');
    assert.equal(updated?.status, 'enviado');
  });

  it('preparePendingOrderPayment fails when stock is fully gone', async () => {
    const { uc, orderRepository, productRepository } = setup([
      sampleProduct({ id: 'prod-1', stock: { M: 1 } }),
    ]);
    const created = await uc.createOrder('u1', 'u1@test.com', 'User', {
      items: [{ productId: 'prod-1', selectedSize: 'M', selectedColor: 'Negro', quantity: 1 }],
      shippingAddress: address,
      deliveryMethod: 'domicilio',
    });
    await productRepository.update('prod-1', { stock: { M: 0 } });
    await orderRepository.updateOrderFields(created.id, {
      itemsAtCreation: [
        {
          productId: 'prod-1',
          name: 'Camiseta',
          price: 20,
          selectedSize: 'M',
          selectedColor: 'Negro',
          quantity: 1,
          image: '',
        },
      ],
    });

    await assert.rejects(
      () => uc.preparePendingOrderPayment(created.id, 'u1'),
      /Ya no hay stock disponible/,
    );
  });
});
