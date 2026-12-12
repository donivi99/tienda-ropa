import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { eurosToStripeCents, getEffectivePrice } from '../../domain/pricing.js';

describe('Domain · pricing', () => {
  // Rule: discounts are applied server-side and rounded to cents.
  it('applies a percent discount and rounds to cents', () => {
    assert.equal(getEffectivePrice(19.99, 10), 17.99);
  });

  // Rule: Stripe amounts are integer euro-cents.
  it('converts euros to Stripe cents', () => {
    assert.equal(eurosToStripeCents(24.99), 2499);
  });
});
