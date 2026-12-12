import type {
  CreatePaymentIntentParams,
  CreatePaymentIntentResult,
  StripePaymentGateway,
} from '../../ports/stripe-payment-gateway.js';
import type { PaymentIntentSnapshot } from '../../../domain/payment/stripe-payment-rules.js';

export interface StoredPaymentIntent extends PaymentIntentSnapshot {
  clientSecret: string | null;
}

export class FakeStripeGateway implements StripePaymentGateway {
  configured = true;
  readonly intents = new Map<string, StoredPaymentIntent>();
  readonly canceled = new Set<string>();
  readonly refunds = new Map<string, string>();
  createRefundCalls: string[] = [];

  isConfigured(): boolean {
    return this.configured;
  }

  seedIntent(intent: StoredPaymentIntent): void {
    this.intents.set(intent.id, { ...intent });
  }

  async retrievePaymentIntent(
    id: string,
  ): Promise<PaymentIntentSnapshot & { clientSecret: string | null }> {
    const intent = this.intents.get(id);
    if (!intent) {
      throw new Error(`PaymentIntent ${id} not found`);
    }
    return intent;
  }

  async createPaymentIntent(params: CreatePaymentIntentParams): Promise<CreatePaymentIntentResult> {
    const id = `pi_fake_${this.intents.size + 1}`;
    const record: StoredPaymentIntent = {
      id,
      amount: params.amount,
      status: 'requires_payment_method',
      metadata: { ...params.metadata },
      clientSecret: `${id}_secret`,
    };
    this.intents.set(id, record);
    return { id, clientSecret: record.clientSecret! };
  }

  async cancelPaymentIntent(id: string): Promise<void> {
    this.canceled.add(id);
    const intent = this.intents.get(id);
    if (intent) {
      intent.status = 'canceled';
    }
  }

  async listRefundsForPaymentIntent(paymentIntentId: string): Promise<string | null> {
    return this.refunds.get(paymentIntentId) ?? null;
  }

  async createRefund(paymentIntentId: string): Promise<string> {
    this.createRefundCalls.push(paymentIntentId);
    const refundId = `re_${paymentIntentId}`;
    this.refunds.set(paymentIntentId, refundId);
    return refundId;
  }

  async constructWebhookEvent(
    rawBody: Buffer,
    signature: string,
    webhookSecret: string,
  ): Promise<{ type: string; paymentIntent: PaymentIntentSnapshot }> {
    void rawBody;
    void signature;
    void webhookSecret;
    throw new Error('not implemented in fake');
  }
}