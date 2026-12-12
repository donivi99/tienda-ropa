import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { assertValidOrderItemQuantity } from '../../../domain/order/order-items.js';

describe('domain assertValidOrderItemQuantity', () => {
  it('accepts quantities from 1 to 99', () => {
    assert.doesNotThrow(() => assertValidOrderItemQuantity(1));
    assert.doesNotThrow(() => assertValidOrderItemQuantity(99));
  });

  it('rejects zero, negative, and over-limit quantities', () => {
    assert.throws(() => assertValidOrderItemQuantity(0), /Ítem de pedido inválido/);
    assert.throws(() => assertValidOrderItemQuantity(100), /Ítem de pedido inválido/);
  });
});
