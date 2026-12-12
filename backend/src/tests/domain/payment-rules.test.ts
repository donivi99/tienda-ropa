import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PaymentValidationError,
  assertPendingOrderForPayment,
  formatPayPalAmount,
  isOrderPaymentReleasable,
  resolvePayPalCaptureWebhookAction,
  type OrderPaymentRecord,
} from '../../domain/payment/payment-order.js';
import {
  assertPaymentIntentMatchesOrder,
  getStripePaymentReleaseAction,
  type PaymentIntentSnapshot,
} from '../../domain/payment/stripe-payment-rules.js';

function order(overrides: Partial<OrderPaymentRecord> = {}): OrderPaymentRecord {
  return {
    id: 'o1',
    userId: 'u1',
    status: 'pendiente_pago',
    total: 24.99,
    ...overrides,
  };
}

function intent(overrides: Partial<PaymentIntentSnapshot> = {}): PaymentIntentSnapshot {
  return {
    id: 'pi_1',
    amount: 2499,
    status: 'succeeded',
    metadata: { orderId: 'o1', userId: 'u1' },
    ...overrides,
  };
}

describe('Domain · payment safety rules', () => {
  // --- Shared release / pending checks ---
  it('only releases payment holds for statuses that still need cleanup', () => {
    assert.equal(isOrderPaymentReleasable('pendiente_pago'), true);
    assert.equal(isOrderPaymentReleasable('pagado'), false);
  });

  it('rejects payment attempts that are not pending or not owned by the buyer', () => {
    assert.throws(
      () => assertPendingOrderForPayment(order({ userId: 'other' }), 'u1'),
      PaymentValidationError,
    );
    assert.throws(
      () => assertPendingOrderForPayment(order({ status: 'pagado' }), 'u1'),
      PaymentValidationError,
    );
  });

  // --- PayPal ---
  it('formats PayPal amounts with exactly two decimals', () => {
    assert.equal(formatPayPalAmount(24.9), '24.90');
  });

  it('routes PayPal capture webhooks: fulfill pending, refund canceled, ignore duplicates', () => {
    assert.equal(resolvePayPalCaptureWebhookAction(order(), 'cap_1'), 'fulfill');
    assert.equal(
      resolvePayPalCaptureWebhookAction(order({ status: 'cancelado' }), 'cap_1'),
      'refund_canceled',
    );
    assert.equal(
      resolvePayPalCaptureWebhookAction(
        order({ status: 'pagado', paypalCaptureId: 'cap_1' }),
        'cap_1',
      ),
      'ignore',
    );
  });

  // --- Stripe ---
  it('cancels open PaymentIntents and refunds succeeded ones when releasing a hold', () => {
    assert.equal(getStripePaymentReleaseAction('requires_payment_method'), 'cancel');
    assert.equal(getStripePaymentReleaseAction('succeeded'), 'refund');
    assert.equal(getStripePaymentReleaseAction('canceled'), 'none');
  });

  it('accepts a Stripe PaymentIntent only when order, user, amount and PI id match', () => {
    const result = assertPaymentIntentMatchesOrder(
      order({ stripePaymentIntentId: 'pi_1' }),
      intent(),
      { requireSucceeded: true },
    );
    assert.equal(result, 'ready');
  });
});
