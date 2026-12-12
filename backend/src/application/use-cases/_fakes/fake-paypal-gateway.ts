import type {
  PayPalOrderSnapshot,
  PayPalPaymentGateway,
} from '../../ports/paypal-payment-gateway.js';

export function createFakePayPalGateway(options?: {
  configured?: boolean;
}): PayPalPaymentGateway & {
  orders: Map<string, PayPalOrderSnapshot>;
} {
  const orders = new Map<string, PayPalOrderSnapshot>();
  let seq = 0;
  const configured = options?.configured ?? true;

  return {
    orders,
    isConfigured: () => configured,
    async getOrder(paypalOrderId) {
      const order = orders.get(paypalOrderId);
      if (!order) throw new Error('PayPal order not found');
      return order;
    },
    async createCheckoutOrder({ orderId, amountValue }) {
      seq += 1;
      const id = `paypal_${seq}`;
      const snapshot: PayPalOrderSnapshot = {
        id,
        status: 'CREATED',
        purchaseUnits: [
          {
            referenceId: orderId,
            customId: orderId,
            amount: { currencyCode: 'EUR', value: amountValue },
          },
        ],
      };
      orders.set(id, snapshot);
      return snapshot;
    },
    async captureOrder(paypalOrderId) {
      const existing = orders.get(paypalOrderId);
      if (!existing) throw new Error('PayPal order not found');
      const captured: PayPalOrderSnapshot = {
        ...existing,
        status: 'COMPLETED',
        purchaseUnits: existing.purchaseUnits?.map((u) => ({
          ...u,
          payments: {
            captures: [{ id: `cap_${paypalOrderId}`, status: 'COMPLETED', amount: u.amount }],
          },
        })),
      };
      orders.set(paypalOrderId, captured);
      return captured;
    },
    async refundCapture(captureId) {
      return { id: `refund_${captureId}` };
    },
    async verifyWebhookSignature() {
      // no-op success
    },
  };
}
