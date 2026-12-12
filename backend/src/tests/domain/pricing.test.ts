import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { eurosToStripeCents, getEffectivePrice } from '../../domain/pricing.js';

describe('domain pricing', () => {
  it('returns base price when discount is missing or zero', () => {
    assert.equal(getEffectivePrice(25), 25);
    assert.equal(getEffectivePrice(25, 0), 25);
  });

  it('applies discount rounded to cents', () => {
    assert.equal(getEffectivePrice(19.99, 10), 17.99);
    assert.equal(getEffectivePrice(40, 50), 20);
  });

  it('converts euros to integer stripe cents', () => {
    assert.equal(eurosToStripeCents(24.99), 2499);
    assert.equal(eurosToStripeCents(4.99), 499);
  });
});
