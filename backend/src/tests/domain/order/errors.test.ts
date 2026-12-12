import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { StockInsufficientError, isStockInsufficientError } from '../../../domain/order/errors.js';

describe('domain order errors', () => {
  it('identifies StockInsufficientError instances', () => {
    assert.equal(isStockInsufficientError(new StockInsufficientError('agotado')), true);
    assert.equal(isStockInsufficientError(new Error('other')), false);
    assert.equal(isStockInsufficientError(null), false);
  });
});
