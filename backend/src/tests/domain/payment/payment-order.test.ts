import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PaymentValidationError,
  assertPendingOrderForPayment,
  assertWebhookCaptureAmount,
  formatPayPalAmount,
  getPaymentReferenceId,
  isOrderPaymentReleasable,
  resolvePayPalCaptureWebhookAction,
  type OrderPaymentRecord,
} from '../../../domain/payment/payment-order.js';

function order(overrides: Partial<OrderPaymentRecord> = {}): OrderPaymentRecord {
  return {
    id: 'o1',
    userId: 'u1',
    status: 'pendiente_pago',
    total: 24.99,
    ...overrides,
  };
}

describe('domain payment-order', () => {
  it('formats PayPal amounts with two decimals', () => {
    assert.equal(formatPayPalAmount(24.9), '24.90');
  });

  it('assertPendingOrderForPayment enforces owner, status and total', () => {
    assert.doesNotThrow(() => assertPendingOrderForPayment(order(), 'u1'));
    assert.throws(() => assertPendingOrderForPayment(order(), 'other'), PaymentValidationError);
    assert.throws(
      () => assertPendingOrderForPayment(order({ status: 'pagado' }), 'u1'),
      PaymentValidationError,
    );
    assert.throws(
      () => assertPendingOrderForPayment(order({ total: 0 }), 'u1'),
      PaymentValidationError,
    );
  });

  it('getPaymentReferenceId picks stripe or paypal refs', () => {
    assert.equal(
      getPaymentReferenceId(order({ stripePaymentIntentId: 'pi_1' }), 'stripe'),
      'pi_1',
    );
    assert.equal(
      getPaymentReferenceId(order({ paypalCaptureId: 'cap_1' }), 'paypal'),
      'cap_1',
    );
  });

  it('resolvePayPalCaptureWebhookAction covers fulfillment paths', () => {
    assert.equal(
      resolvePayPalCaptureWebhookAction(order({ status: 'pagado', paypalCaptureId: 'c1' }), 'c1'),
      'ignore',
    );
    assert.equal(resolvePayPalCaptureWebhookAction(order({ status: 'cancelado' }), 'c1'), 'refund_canceled');
    assert.equal(
      resolvePayPalCaptureWebhookAction(order({ status: 'reembolso_pendiente' }), 'c1'),
      'retry_refund',
    );
    assert.equal(resolvePayPalCaptureWebhookAction(order(), 'c1'), 'fulfill');
  });

  it('assertWebhookCaptureAmount matches formatted total', () => {
    assert.doesNotThrow(() => assertWebhookCaptureAmount(order(), '24.99'));
    assert.throws(() => assertWebhookCaptureAmount(order(), '10.00'), PaymentValidationError);
  });

  it('isOrderPaymentReleasable for releasable statuses only', () => {
    assert.equal(isOrderPaymentReleasable('pendiente_pago'), true);
    assert.equal(isOrderPaymentReleasable('pagado'), false);
  });
});
