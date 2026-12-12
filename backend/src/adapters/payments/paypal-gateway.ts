import type {
  PayPalOrderSnapshot,
  PayPalPaymentGateway,
} from '../../application/ports/paypal-payment-gateway.js';
import { PaymentValidationError } from '../../domain/payment/payment-order.js';
import { isRetryableHttpStatus, withExternalApiRetry } from './external-api-retry.js';

type PayPalMode = 'sandbox' | 'live';

interface PayPalTokenResponse {
  access_token: string;
  expires_in: number;
}

interface PayPalOrderResponse {
  id: string;
  status: string;
  purchase_units?: Array<{
    reference_id?: string;
    custom_id?: string;
    amount?: { currency_code?: string; value?: string };
    payments?: {
      captures?: Array<{ id: string; status: string; amount?: { value?: string } }>;
    };
  }>;
}

let cachedToken: { value: string; expiresAt: number } | null = null;

function getPayPalMode(): PayPalMode {
  const mode = process.env.PAYPAL_MODE?.trim().toLowerCase();
  return mode === 'live' ? 'live' : 'sandbox';
}

function getPayPalBaseUrl(): string {
  return getPayPalMode() === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}

function getPayPalCredentials(): { clientId: string; clientSecret: string } {
  const clientId = process.env.PAYPAL_CLIENT_ID?.trim();
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new Error('Credenciales PayPal no configuradas');
  }
  return { clientId, clientSecret };
}

function mapPayPalOrder(raw: PayPalOrderResponse): PayPalOrderSnapshot {
  return {
    id: raw.id,
    status: raw.status,
    purchaseUnits: raw.purchase_units?.map((unit) => ({
      referenceId: unit.reference_id,
      customId: unit.custom_id,
      amount: unit.amount
        ? { currencyCode: unit.amount.currency_code, value: unit.amount.value }
        : undefined,
      payments: unit.payments
        ? {
            captures: unit.payments.captures?.map((c) => ({
              id: c.id,
              status: c.status,
              amount: c.amount,
            })),
          }
        : undefined,
    })),
  };
}

export function createPayPalPaymentGateway(): PayPalPaymentGateway {
  async function getPayPalAccessToken(): Promise<string> {
    const now = Date.now();
    if (cachedToken && cachedToken.expiresAt > now + 30_000) {
      return cachedToken.value;
    }

    const { clientId, clientSecret } = getPayPalCredentials();
    const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

    const data = await withExternalApiRetry(async () => {
      const response = await fetch(`${getPayPalBaseUrl()}/v1/oauth2/token`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: 'grant_type=client_credentials',
      });

      if (!response.ok) {
        const err = new Error('No se pudo obtener token de PayPal') as Error & { status?: number };
        err.status = response.status;
        throw err;
      }

      return response.json() as Promise<PayPalTokenResponse>;
    });

    cachedToken = {
      value: data.access_token,
      expiresAt: now + data.expires_in * 1000,
    };

    return data.access_token;
  }

  async function paypalFetch<T>(
    path: string,
    options: {
      method?: string;
      body?: unknown;
      requestId?: string;
      retry?: boolean;
    } = {},
  ): Promise<T> {
    const token = await getPayPalAccessToken();
    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    };

    if (options.requestId) {
      headers['PayPal-Request-Id'] = options.requestId;
    }

    const execute = async (): Promise<T> => {
      const response = await fetch(`${getPayPalBaseUrl()}${path}`, {
        method: options.method ?? 'GET',
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
      });

      const text = await response.text();
      const data = text ? (JSON.parse(text) as T & { message?: string }) : ({} as T);

      if (!response.ok) {
        const message =
          (data as { message?: string }).message ?? `Error PayPal ${response.status} en ${path}`;
        const err = new Error(message) as Error & { status?: number };
        err.status = response.status;
        throw err;
      }

      return data;
    };

    if (options.retry === false) {
      return execute();
    }

    return withExternalApiRetry(execute, {
      shouldRetry: (err) => {
        const status = (err as { status?: number }).status;
        return typeof status === 'number' && isRetryableHttpStatus(status);
      },
    });
  }

  return {
    isConfigured(): boolean {
      return Boolean(
        process.env.PAYPAL_CLIENT_ID?.trim() && process.env.PAYPAL_CLIENT_SECRET?.trim(),
      );
    },

    async getOrder(paypalOrderId) {
      const raw = await paypalFetch<PayPalOrderResponse>(
        `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}`,
        { retry: true },
      );
      return mapPayPalOrder(raw);
    },

    async createCheckoutOrder({ orderId, amountValue, requestId }) {
      const raw = await paypalFetch<PayPalOrderResponse>('/v2/checkout/orders', {
        method: 'POST',
        body: {
          intent: 'CAPTURE',
          purchase_units: [
            {
              reference_id: orderId,
              custom_id: orderId,
              amount: {
                currency_code: 'EUR',
                value: amountValue,
              },
            },
          ],
        },
        requestId,
      });
      return mapPayPalOrder(raw);
    },

    async captureOrder(paypalOrderId, requestId) {
      const raw = await paypalFetch<PayPalOrderResponse>(
        `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
        {
          method: 'POST',
          requestId,
        },
      );
      return mapPayPalOrder(raw);
    },

    async refundCapture(captureId, requestId) {
      return paypalFetch<{ id: string }>(
        `/v2/payments/captures/${encodeURIComponent(captureId)}/refund`,
        {
          method: 'POST',
          body: {},
          requestId,
        },
      );
    },

    async verifyWebhookSignature(headers, event, webhookId) {
      const verification = await paypalFetch<{ verification_status?: string }>(
        '/v1/notifications/verify-webhook-signature',
        {
          method: 'POST',
          body: {
            auth_algo: headers['paypal-auth-algo'],
            cert_url: headers['paypal-cert-url'],
            transmission_id: headers['paypal-transmission-id'],
            transmission_sig: headers['paypal-transmission-sig'],
            transmission_time: headers['paypal-transmission-time'],
            webhook_id: webhookId,
            webhook_event: event,
          },
          retry: false,
        },
      );

      if (verification.verification_status !== 'SUCCESS') {
        throw new PaymentValidationError('Webhook PayPal inválido');
      }
    },
  };
}