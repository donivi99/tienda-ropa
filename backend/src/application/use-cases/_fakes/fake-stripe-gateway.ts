import type { PaymentIntentSnapshot } from '../../../domain/payment/stripe-payment-rules.js';
import type {
  CreatePaymentIntentParams,
  StripePaymentGateway,
} from '../../ports/stripe-payment-gateway.js';

export function createFakeStripeGateway(options?: {
  configured?: boolean;
}): StripePaymentGateway & {
  intents: Map<string, PaymentIntentSnapshot & { clientSecret: string | null }>;
  canceled: string[];
  refunds: string[];
} {
  const intents = new Map<string, PaymentIntentSnapshot & { clientSecret: string | null }>();
  const canceled: string[] = [];
  const refunds: string[] = [];
  let seq = 0;
  const configured = options?.configured ?? true;

  return {
    intents,
    canceled,
    refunds,
    isConfigured: () => configured,
    async retrievePaymentIntent(id) {
      const pi = intents.get(id);
      if (!pi) throw new Error('PI not found');
      return pi;
    },
    async createPaymentIntent(params: CreatePaymentIntentParams) {
      seq += 1;
      const id = `pi_fake_${seq}`;
      const clientSecret = `${id}_secret`;
      intents.set(id, {
        id,
        amount: params.amount,
        status: 'requires_payment_method',
        metadata: params.metadata,
        clientSecret,
      });
      return { id, clientSecret };
    },
    async cancelPaymentIntent(id) {
      canceled.push(id);
      const pi = intents.get(id);
      if (pi) intents.set(id, { ...pi, status: 'canceled' });
    },
    async listRefundsForPaymentIntent(paymentIntentId) {
      const existing = refunds.find((r) => r.startsWith(paymentIntentId));
      return existing ?? null;
    },
    async createRefund(paymentIntentId) {
      const id = `re_${paymentIntentId}`;
      refunds.push(id);
      return id;
    },
    async constructWebhookEvent(_rawBody, _signature, _webhookSecret) {
      return {
        type: 'payment_intent.succeeded',
        paymentIntent: {
          id: 'pi_wh',
          amount: 1000,
          status: 'succeeded',
          metadata: { orderId: 'o1', userId: 'u1' },
        },
      };
    },
  };
}
