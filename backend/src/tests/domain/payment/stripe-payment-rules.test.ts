import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PaymentValidationError, type OrderPaymentRecord } from '../../../domain/payment/payment-order.js';
import {
  assertPaymentIntentMatchesOrder,
  getStripePaymentReleaseAction,
  validatePaymentIntentIdentity,
  type PaymentIntentSnapshot,
} from '../../../domain/payment/stripe-payment-rules.js';

function baseOrder(overrides: Partial<OrderPaymentRecord> = {}): OrderPaymentRecord {
  return {
    id: 'order-1',
    status: 'pendiente_pago',
    total: 24.99,
    stripePaymentIntentId: 'pi_test_123',
    userId: 'user-1',
    ...overrides,
  };
}

function basePi(overrides: Partial<PaymentIntentSnapshot> = {}): PaymentIntentSnapshot {
  return {
    id: 'pi_test_123',
    amount: 2499,
    status: 'succeeded',
    metadata: { orderId: 'order-1', userId: 'user-1' },
    ...overrides,
  };
}

describe('domain stripe-payment-rules', () => {
  it('maps PI status to cancel/refund/none', () => {
    assert.equal(getStripePaymentReleaseAction('requires_payment_method'), 'cancel');
    assert.equal(getStripePaymentReleaseAction('succeeded'), 'refund');
    assert.equal(getStripePaymentReleaseAction('canceled'), 'none');
  });

  it('validatePaymentIntentIdentity checks metadata amount and id', () => {
    assert.doesNotThrow(() => validatePaymentIntentIdentity(baseOrder(), basePi()));
    assert.throws(
      () => validatePaymentIntentIdentity(baseOrder(), basePi({ metadata: { orderId: 'x', userId: 'user-1' } })),
      PaymentValidationError,
    );
  });

  it('assertPaymentIntentMatchesOrder returns ready or already_fulfilled', () => {
    assert.equal(assertPaymentIntentMatchesOrder(baseOrder(), basePi()), 'ready');
    assert.equal(
      assertPaymentIntentMatchesOrder(baseOrder({ status: 'pagado' }), basePi()),
      'already_fulfilled',
    );
    assert.throws(
      () => assertPaymentIntentMatchesOrder(baseOrder(), basePi({ status: 'processing' })),
      PaymentValidationError,
    );
    assert.equal(
      assertPaymentIntentMatchesOrder(baseOrder(), basePi({ status: 'processing' }), {
        requireSucceeded: false,
      }),
      'ready',
    );
  });
});
