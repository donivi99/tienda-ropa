import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { SHIPPING_FEE, computeOrderTotals, type OrderItem } from '../../../domain/order/order.js';

describe('domain order totals', () => {
  it('applies shipping fee when there are items', () => {
    const items: OrderItem[] = [
      {
        productId: 'p1',
        name: 'A',
        price: 10,
        selectedSize: 'M',
        selectedColor: 'Negro',
        quantity: 2,
        image: '',
      },
    ];
    const totals = computeOrderTotals(items);
    assert.equal(totals.subtotal, 20);
    assert.equal(totals.shippingFee, SHIPPING_FEE);
    assert.equal(totals.total, Math.round((20 + SHIPPING_FEE) * 100) / 100);
  });

  it('charges zero shipping when cart is empty', () => {
    const totals = computeOrderTotals([]);
    assert.equal(totals.subtotal, 0);
    assert.equal(totals.shippingFee, 0);
    assert.equal(totals.total, 0);
  });
});
