import type {
  PayPalOrderSnapshot,
  PayPalPaymentGateway,
  PayPalRefundResult,
} from '../../ports/paypal-payment-gateway.js';

export class FakePayPalGateway implements PayPalPaymentGateway {
  configured = true;
  readonly orders = new Map<string, PayPalOrderSnapshot>();
  readonly captureCalls: string[] = [];
  readonly refundCalls: Array<{ captureId: string; requestId: string }> = [];
  nextCaptureShouldFail = false;

  isConfigured(): boolean {
    return this.configured;
  }

  seedOrder(order: PayPalOrderSnapshot): void {
    this.orders.set(order.id, structuredClone(order));
  }

  async getOrder(paypalOrderId: string): Promise<PayPalOrderSnapshot> {
    const order = this.orders.get(paypalOrderId);
    if (!order) {
      throw new Error(`PayPal order ${paypalOrderId} not found`);
    }
    return structuredClone(order);
  }

  async createCheckoutOrder(params: {
    orderId: string;
    amountValue: string;
    requestId: string;
  }): Promise<PayPalOrderSnapshot> {
    void params.requestId;
    const id = `PAYPAL-${this.orders.size + 1}`;
    const snapshot: PayPalOrderSnapshot = {
      id,
      status: 'CREATED',
      purchaseUnits: [
        {
          referenceId: params.orderId,
          customId: params.orderId,
          amount: { currencyCode: 'EUR', value: params.amountValue },
        },
      ],
    };
    this.orders.set(id, snapshot);
    return structuredClone(snapshot);
  }

  async captureOrder(paypalOrderId: string, requestId: string): Promise<PayPalOrderSnapshot> {
    this.captureCalls.push(paypalOrderId);
    void requestId;
    if (this.nextCaptureShouldFail) {
      throw new Error('capture failed');
    }
    const existing = this.orders.get(paypalOrderId);
    if (!existing) {
      throw new Error(`PayPal order ${paypalOrderId} not found`);
    }
    const captureId = `cap-${paypalOrderId}`;
    const completed: PayPalOrderSnapshot = {
      ...existing,
      status: 'COMPLETED',
      purchaseUnits: [
        {
          ...existing.purchaseUnits?.[0],
          payments: {
            captures: [{ id: captureId, status: 'COMPLETED', amount: existing.purchaseUnits?.[0]?.amount }],
          },
        },
      ],
    };
    this.orders.set(paypalOrderId, completed);
    return structuredClone(completed);
  }

  async refundCapture(captureId: string, requestId: string): Promise<PayPalRefundResult> {
    this.refundCalls.push({ captureId, requestId });
    return { id: `ref-${captureId}` };
  }

  async verifyWebhookSignature(
    headers: Record<string, string | string[] | undefined>,
    event: unknown,
    webhookId: string,
  ): Promise<void> {
    void headers;
    void event;
    void webhookId;
  }
}