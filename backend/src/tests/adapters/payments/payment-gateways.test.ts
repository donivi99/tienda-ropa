import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createFakePayPalGateway } from '../../../application/use-cases/_fakes/fake-paypal-gateway.js';
import { createFakeStripeGateway } from '../../../application/use-cases/_fakes/fake-stripe-gateway.js';

describe('payment gateway simulation pieces', () => {
  it('fake stripe gateway creates and retrieves payment intents', async () => {
    const stripe = createFakeStripeGateway();
    assert.equal(stripe.isConfigured(), true);
    const created = await stripe.createPaymentIntent({
      amount: 2499,
      currency: 'eur',
      metadata: { orderId: 'o1', userId: 'u1' },
    });
    const retrieved = await stripe.retrievePaymentIntent(created.id);
    assert.equal(retrieved.amount, 2499);
    assert.equal(retrieved.metadata.orderId, 'o1');
  });

  it('fake paypal gateway creates and captures orders', async () => {
    const paypal = createFakePayPalGateway();
    const created = await paypal.createCheckoutOrder({
      orderId: 'o1',
      amountValue: '24.99',
      requestId: 'req-1',
    });
    const captured = await paypal.captureOrder(created.id, 'req-2');
    assert.equal(captured.status, 'COMPLETED');
    assert.ok(captured.purchaseUnits?.[0]?.payments?.captures?.[0]?.id);
  });

  it('reports unconfigured providers', () => {
    assert.equal(createFakeStripeGateway({ configured: false }).isConfigured(), false);
    assert.equal(createFakePayPalGateway({ configured: false }).isConfigured(), false);
  });
});
