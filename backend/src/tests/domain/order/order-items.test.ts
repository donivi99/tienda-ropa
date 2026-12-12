import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { OrderItem } from '../../../domain/order/order.js';
import {
  computeAppliedQuantity,
  resolveOrderItemFromProduct,
  syncSingleOrderItemWithStock,
  type StockSyncProduct,
} from '../../../domain/order/order-items.js';

function baseItem(overrides: Partial<OrderItem> = {}): OrderItem {
  return {
    productId: 'prod-1',
    name: 'Camiseta',
    price: 19.99,
    selectedSize: 'M',
    selectedColor: 'Negro',
    quantity: 3,
    image: '',
    ...overrides,
  };
}

function baseProduct(overrides: Partial<StockSyncProduct> = {}): StockSyncProduct {
  return {
    name: 'Camiseta',
    price: 19.99,
    discountPercent: 0,
    images: ['https://example.com/img.jpg'],
    sizes: ['M'],
    colors: ['Negro'],
    stock: { M: 10 },
    isActive: true,
    ...overrides,
  };
}

describe('computeAppliedQuantity', () => {
  it('returns requested quantity when stock is enough', () => {
    assert.equal(computeAppliedQuantity(3, 10), 3);
  });
  it('returns available stock when partial', () => {
    assert.equal(computeAppliedQuantity(5, 2), 2);
  });
  it('returns 0 when no stock', () => {
    assert.equal(computeAppliedQuantity(3, 0), 0);
  });
});

describe('syncSingleOrderItemWithStock', () => {
  it('keeps quantity when stock is sufficient', () => {
    const { item, adjustment } = syncSingleOrderItemWithStock(baseItem(), baseProduct());
    assert.equal(item?.quantity, 3);
    assert.equal(adjustment, null);
  });

  it('adjusts quantity to nearest available stock', () => {
    const { item, adjustment } = syncSingleOrderItemWithStock(
      baseItem({ quantity: 5 }),
      baseProduct({ stock: { M: 2 } }),
    );
    assert.equal(item?.quantity, 2);
    assert.equal(adjustment?.appliedQuantity, 2);
  });

  it('removes item when stock is zero', () => {
    const { item, adjustment } = syncSingleOrderItemWithStock(
      baseItem(),
      baseProduct({ stock: { M: 0 } }),
    );
    assert.equal(item, null);
    assert.equal(adjustment?.appliedQuantity, 0);
  });

  it('throws when product is missing', () => {
    assert.throws(() => syncSingleOrderItemWithStock(baseItem(), null), /no encontrado/);
  });

  it('throws when product is inactive', () => {
    assert.throws(
      () => syncSingleOrderItemWithStock(baseItem(), baseProduct({ isActive: false })),
      /no disponible/,
    );
  });

  it('throws when size is invalid', () => {
    assert.throws(
      () => syncSingleOrderItemWithStock(baseItem({ selectedSize: 'XL' }), baseProduct()),
      /Talla no válida/,
    );
  });

  it('recalculates price from current product data', () => {
    const { item } = syncSingleOrderItemWithStock(
      baseItem({ price: 99 }),
      baseProduct({ price: 40, discountPercent: 50 }),
    );
    assert.equal(item?.price, 20);
  });
});

describe('resolveOrderItemFromProduct', () => {
  it('requires full stock on create path', () => {
    assert.throws(
      () =>
        resolveOrderItemFromProduct(
          { productId: 'prod-1', selectedSize: 'M', selectedColor: 'Negro', quantity: 5 },
          baseProduct({ stock: { M: 2 } }),
        ),
      /Stock insuficiente/,
    );
  });

  it('resolves line with effective price', () => {
    const item = resolveOrderItemFromProduct(
      { productId: 'prod-1', selectedSize: 'M', selectedColor: 'Negro', quantity: 2 },
      baseProduct({ price: 20, discountPercent: 10 }),
    );
    assert.equal(item.quantity, 2);
    assert.equal(item.price, 18);
  });
});
