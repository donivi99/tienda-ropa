import Stripe from 'stripe';
import type { PaymentIntentSnapshot } from '../../domain/payment/stripe-payment-rules.js';
import type {
  CreatePaymentIntentParams,
  StripePaymentGateway,
} from '../../application/ports/stripe-payment-gateway.js';

let stripeClient: Stripe | null = null;

function getStripe(): Stripe {
  if (!stripeClient) {
    const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!secretKey) {
      throw new Error('STRIPE_SECRET_KEY no configurada');
    }
    stripeClient = new Stripe(secretKey);
  }
  return stripeClient;
}

function toPaymentIntentSnapshot(pi: Stripe.PaymentIntent): PaymentIntentSnapshot {
  return {
    id: pi.id,
    amount: pi.amount,
    status: pi.status,
    metadata: {
      orderId: pi.metadata.orderId,
      userId: pi.metadata.userId,
    },
  };
}

export function createStripePaymentGateway(): StripePaymentGateway {
  return {
    isConfigured(): boolean {
      return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
    },

    async retrievePaymentIntent(id) {
      const stripe = getStripe();
      const pi = await stripe.paymentIntents.retrieve(id);
      return {
        ...toPaymentIntentSnapshot(pi),
        clientSecret: pi.client_secret,
      };
    },

    async createPaymentIntent(params: CreatePaymentIntentParams) {
      const stripe = getStripe();
      const paymentIntent = await stripe.paymentIntents.create({
        amount: params.amount,
        currency: params.currency,
        automatic_payment_methods: { enabled: true },
        metadata: params.metadata,
      });

      if (!paymentIntent.client_secret) {
        throw new Error('No se pudo crear la sesión de pago');
      }

      return {
        id: paymentIntent.id,
        clientSecret: paymentIntent.client_secret,
      };
    },

    async cancelPaymentIntent(id) {
      const stripe = getStripe();
      await stripe.paymentIntents.cancel(id);
    },

    async listRefundsForPaymentIntent(paymentIntentId) {
      const stripe = getStripe();
      const existingRefunds = await stripe.refunds.list({ payment_intent: paymentIntentId, limit: 1 });
      return existingRefunds.data[0]?.id ?? null;
    },

    async createRefund(paymentIntentId) {
      const stripe = getStripe();
      const refund = await stripe.refunds.create({ payment_intent: paymentIntentId });
      return refund.id;
    },

    async constructWebhookEvent(rawBody, signature, webhookSecret) {
      const stripe = getStripe();
      const event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);

      if (event.type !== 'payment_intent.succeeded' && event.type !== 'payment_intent.payment_failed') {
        return {
          type: event.type,
          paymentIntent: toPaymentIntentSnapshot(event.data.object as Stripe.PaymentIntent),
        };
      }

      return {
        type: event.type,
        paymentIntent: toPaymentIntentSnapshot(event.data.object as Stripe.PaymentIntent),
      };
    },
  };
}