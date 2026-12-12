import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SHIPPING_FEE,
  computeOrderTotals,
  type OrderItem,
} from '../../domain/order/order.js';
import {
  computeAppliedQuantity,
  syncSingleOrderItemWithStock,
  type StockSyncProduct,
} from '../../domain/order/order-items.js';
import {
  getAdminAllowedStatuses,
  isAdminCancelWithStockRestore,
  isAdminOrderTransitionAllowed,
} from '../../domain/order/order-transitions.js';

const line = (quantity: number): OrderItem => ({
  productId: 'prod-1',
  name: 'Camiseta',
  price: 20,
  selectedSize: 'M',
  selectedColor: 'Negro',
  quantity,
  image: '',
});

const product = (stock: number): StockSyncProduct => ({
  id: 'prod-1',
  name: 'Camiseta',
  price: 20,
  isActive: true,
  sizes: ['M'],
  colors: ['Negro'],
  stock: { M: stock },
});

describe('Domain · order totals, stock and admin transitions', () => {
  // --- Totals ---
  it('adds the flat shipping fee when the cart has items', () => {
    const totals = computeOrderTotals([line(2)]);
    assert.equal(totals.subtotal, 40);
    assert.equal(totals.shippingFee, SHIPPING_FEE);
    assert.equal(totals.total, Math.round((40 + SHIPPING_FEE) * 100) / 100);
  });

  // --- Stock sync (payment-time adjustment) ---
  it('caps requested quantity to available stock', () => {
    assert.equal(computeAppliedQuantity(5, 2), 2);
  });

  it('removes a line when stock for that size is zero', () => {
    const { item, adjustment } = syncSingleOrderItemWithStock(line(3), product(0));
    assert.equal(item, null);
    assert.equal(adjustment?.appliedQuantity, 0);
  });

  // --- Admin status machine ---
  it('blocks admin from marking unpaid orders as pagado (payments own that transition)', () => {
    assert.equal(isAdminOrderTransitionAllowed('pendiente_pago', 'pagado'), false);
  });

  it('allows fulfillment path pagado → enviado / entregado, and cancel from pagado', () => {
    assert.deepEqual(getAdminAllowedStatuses('pagado'), ['enviado', 'entregado', 'cancelado']);
  });

  it('restores stock only when cancelling a paid or shipped order', () => {
    assert.equal(isAdminCancelWithStockRestore('pagado'), true);
    assert.equal(isAdminCancelWithStockRestore('enviado'), true);
    assert.equal(isAdminCancelWithStockRestore('pendiente_pago'), false);
  });
});
