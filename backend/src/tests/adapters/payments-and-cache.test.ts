import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryCacheStore } from '../../adapters/cache/memory-cache.js';
import { createFakePayPalGateway } from '../../application/use-cases/_fakes/fake-paypal-gateway.js';
import { createFakeStripeGateway } from '../../application/use-cases/_fakes/fake-stripe-gateway.js';

describe('Adapters · payment gateway fakes and memory cache', () => {
  // Simulation pieces used by application tests (ports without live Stripe/PayPal).
  it('fake Stripe gateway creates and retrieves PaymentIntents', async () => {
    const stripe = createFakeStripeGateway();
    const created = await stripe.createPaymentIntent({
      amount: 2499,
      currency: 'eur',
      metadata: { orderId: 'o1', userId: 'u1' },
    });
    const retrieved = await stripe.retrievePaymentIntent(created.id);
    assert.equal(retrieved.amount, 2499);
    assert.equal(retrieved.metadata.orderId, 'o1');
  });

  it('fake PayPal gateway creates then captures an order', async () => {
    const paypal = createFakePayPalGateway();
    const created = await paypal.createCheckoutOrder({
      orderId: 'o1',
      amountValue: '24.99',
      requestId: 'req-1',
    });
    const captured = await paypal.captureOrder(created.id, 'req-2');
    assert.equal(captured.status, 'COMPLETED');
  });

  // Cache adapter: admin dashboard keys are invalidated by prefix.
  it('stores cache values and invalidates by key prefix', () => {
    const cache = createMemoryCacheStore();
    cache.set('admin:a', 1, 60_000);
    cache.set('admin:b', 2, 60_000);
    cache.invalidatePrefix('admin:');
    assert.equal(cache.get('admin:a'), null);
  });
});
