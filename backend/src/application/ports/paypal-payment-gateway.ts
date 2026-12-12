export interface PayPalOrderSnapshot {
  id: string;
  status: string;
  purchaseUnits?: Array<{
    referenceId?: string;
    customId?: string;
    amount?: { currencyCode?: string; value?: string };
    payments?: {
      captures?: Array<{ id: string; status: string; amount?: { value?: string } }>;
    };
  }>;
}

export interface PayPalRefundResult {
  id: string;
}

export interface PayPalPaymentGateway {
  isConfigured(): boolean;
  getOrder(paypalOrderId: string): Promise<PayPalOrderSnapshot>;
  createCheckoutOrder(params: {
    orderId: string;
    amountValue: string;
    requestId: string;
  }): Promise<PayPalOrderSnapshot>;
  captureOrder(paypalOrderId: string, requestId: string): Promise<PayPalOrderSnapshot>;
  refundCapture(captureId: string, requestId: string): Promise<PayPalRefundResult>;
  verifyWebhookSignature(
    headers: Record<string, string | string[] | undefined>,
    event: unknown,
    webhookId: string,
  ): Promise<void>;
}