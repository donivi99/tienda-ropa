import type { PaymentIntentSnapshot } from '../../domain/payment/stripe-payment-rules.js';

export interface CreatePaymentIntentParams {
  amount: number;
  currency: string;
  metadata: { orderId: string; userId: string };
}

export interface CreatePaymentIntentResult {
  id: string;
  clientSecret: string;
}

export interface StripePaymentGateway {
  isConfigured(): boolean;
  retrievePaymentIntent(id: string): Promise<PaymentIntentSnapshot & { clientSecret: string | null }>;
  createPaymentIntent(params: CreatePaymentIntentParams): Promise<CreatePaymentIntentResult>;
  cancelPaymentIntent(id: string): Promise<void>;
  listRefundsForPaymentIntent(paymentIntentId: string): Promise<string | null>;
  createRefund(paymentIntentId: string): Promise<string>;
  constructWebhookEvent(rawBody: Buffer, signature: string, webhookSecret: string): Promise<{
    type: string;
    paymentIntent: PaymentIntentSnapshot;
  }>;
}