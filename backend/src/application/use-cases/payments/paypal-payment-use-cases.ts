import type { PayPalPaymentGateway, PayPalOrderSnapshot } from '../../ports/paypal-payment-gateway.js';
import type { OrderUseCases } from '../orders/order-use-cases.js';
import {
  assertPendingOrderForPayment,
  assertWebhookCaptureAmount,
  formatPayPalAmount,
  resolvePayPalCaptureWebhookAction,
  type OrderPaymentRecord,
  PaymentValidationError,
} from '../../../domain/payment/payment-order.js';
import { isStockInsufficientError } from '../../../domain/order/errors.js';
import type { RefundPendingReason } from '../../../domain/order/order.js';

const REFUND_PENDING_USER_MESSAGE =
  'Estamos procesando el reembolso. Si no lo recibes en 48 h, contacta con soporte.';

const REUSABLE_PAYPAL_ORDER_STATUSES = new Set(['CREATED', 'APPROVED', 'PAYER_ACTION_REQUIRED']);

export interface PayPalPaymentUseCasesDeps {
  orders: OrderUseCases;
  paypalGateway: PayPalPaymentGateway;
}

function asOrderPaymentRecord(order: OrderPaymentRecord): OrderPaymentRecord {
  return order;
}

function extractCaptureId(order: PayPalOrderSnapshot): string | null {
  const capture = order.purchaseUnits?.[0]?.payments?.captures?.[0];
  return capture?.id ?? null;
}

function assertPayPalOrderMatches(
  order: OrderPaymentRecord,
  paypalOrder: PayPalOrderSnapshot,
  paypalOrderId: string,
): void {
  if (paypalOrder.id !== paypalOrderId) {
    throw new PaymentValidationError('Orden PayPal no coincide');
  }

  const unit = paypalOrder.purchaseUnits?.[0];
  if (unit?.customId !== order.id && unit?.referenceId !== order.id) {
    throw new PaymentValidationError('Orden PayPal no coincide con el pedido');
  }

  const amountValue = unit?.amount?.value;
  const expected = formatPayPalAmount(order.total ?? 0);
  if (amountValue !== expected) {
    throw new PaymentValidationError('Importe de pago PayPal no coincide');
  }
}

export function createPayPalPaymentUseCases(deps: PayPalPaymentUseCasesDeps) {
  const { orders, paypalGateway } = deps;

  function isPayPalConfigured(): boolean {
    return paypalGateway.isConfigured();
  }

  async function issuePayPalRefundOrMarkPending(
    orderId: string,
    captureId: string,
    reason: RefundPendingReason,
  ): Promise<'refunded' | 'pending'> {
    try {
      const refund = await paypalGateway.refundCapture(captureId, `refund:${orderId}:${captureId}`);

      const marked = await orders.markOrderRefundedPayPal(orderId, refund.id, captureId);
      if (!marked) {
        const errMsg = 'No se pudo actualizar el pedido tras el reembolso en PayPal';
        await orders.markOrderRefundPendingPayPal(orderId, captureId, reason, errMsg);
        return 'pending';
      }
      return 'refunded';
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err);
      await orders.markOrderRefundPendingPayPal(orderId, captureId, reason, errMsg);
      return 'pending';
    }
  }

  async function fulfillPaidOrderOrRefundPayPal(orderId: string, captureId: string) {
    try {
      return await orders.fulfillPaidOrder(orderId, captureId, 'paypal');
    } catch (err) {
      if (!isStockInsufficientError(err)) {
        throw err;
      }

      const outcome = await issuePayPalRefundOrMarkPending(orderId, captureId, 'stock_insufficient');
      if (outcome === 'pending') {
        throw new Error(
          `El producto se agotó durante el pago. ${REFUND_PENDING_USER_MESSAGE}`,
        );
      }

      throw new Error('El producto se agotó durante el pago; se ha procesado el reembolso.');
    }
  }

  async function tryReusePayPalOrder(
    order: OrderPaymentRecord,
    existingPayPalOrderId: string,
  ): Promise<string | null> {
    try {
      const existing = await paypalGateway.getOrder(existingPayPalOrderId);
      if (!REUSABLE_PAYPAL_ORDER_STATUSES.has(existing.status)) {
        return null;
      }
      assertPayPalOrderMatches(order, existing, existingPayPalOrderId);
      return existingPayPalOrderId;
    } catch {
      return null;
    }
  }

  async function createPayPalOrder(orderId: string, userId: string) {
    const prepared = await orders.preparePendingOrderPayment(orderId, userId);
    const order = asOrderPaymentRecord(prepared.order);
    assertPendingOrderForPayment(order, userId);

    const existingPayPalOrderId =
      typeof order.paypalOrderId === 'string' ? order.paypalOrderId : null;

    if (existingPayPalOrderId) {
      const reusedId = await tryReusePayPalOrder(order, existingPayPalOrderId);
      if (reusedId) {
        return {
          order: prepared.order,
          adjustments: prepared.adjustments,
          quantitySummary: prepared.quantitySummary,
          paypalOrderId: reusedId,
        };
      }
    }

    const amountValue = formatPayPalAmount(order.total ?? 0);
    const paypalOrder = await paypalGateway.createCheckoutOrder({
      orderId,
      amountValue,
      requestId: `create:${orderId}:${amountValue}`,
    });

    const linked = await orders.setOrderPayPalOrderId(orderId, userId, paypalOrder.id);
    if (!linked) {
      throw new Error('El pedido ya no está disponible para pago. Vuelve a intentarlo.');
    }

    return {
      order: prepared.order,
      adjustments: prepared.adjustments,
      quantitySummary: prepared.quantitySummary,
      paypalOrderId: paypalOrder.id,
    };
  }

  async function capturePayPalOrder(orderId: string, userId: string, paypalOrderId: string) {
    const raw = await orders.getOrderById(orderId, userId);
    if (!raw) {
      throw new Error('Pedido no encontrado');
    }

    const order = asOrderPaymentRecord(raw);
    if (order.status === 'pagado') {
      return { id: orderId, status: 'pagado' as const };
    }

    assertPendingOrderForPayment(order, userId);

    if (order.paypalOrderId && order.paypalOrderId !== paypalOrderId) {
      throw new PaymentValidationError('Orden PayPal no coincide con el pedido');
    }

    const existing = await paypalGateway.getOrder(paypalOrderId);
    assertPayPalOrderMatches(order, existing, paypalOrderId);

    let captured = existing;
    if (existing.status !== 'COMPLETED') {
      captured = await paypalGateway.captureOrder(
        paypalOrderId,
        `capture:${orderId}:${paypalOrderId}`,
      );
    }

    const captureId = extractCaptureId(captured);
    if (!captureId) {
      throw new Error('No se pudo confirmar la captura de PayPal');
    }

    return fulfillPaidOrderOrRefundPayPal(orderId, captureId);
  }

  async function reconcilePayPalOrder(orderId: string, userId: string) {
    const raw = await orders.getOrderById(orderId, userId);
    if (!raw) {
      throw new Error('Pedido no encontrado');
    }

    const order = asOrderPaymentRecord(raw);

    if (order.status === 'pagado') {
      return { id: orderId, status: 'pagado' as const };
    }
    if (order.status === 'reembolsado') {
      return { id: orderId, status: 'reembolsado' as const };
    }
    if (order.status === 'reembolso_pendiente') {
      return { id: orderId, status: 'reembolso_pendiente' as const };
    }
    if (order.status === 'cancelado') {
      throw new Error('El pedido fue cancelado');
    }

    const paypalOrderId = order.paypalOrderId;
    if (!paypalOrderId) {
      throw new Error('No hay pago PayPal iniciado para este pedido');
    }

    if (order.status !== 'pendiente_pago') {
      throw new Error('El pedido no está pendiente de pago');
    }

    const existing = await paypalGateway.getOrder(paypalOrderId);
    assertPayPalOrderMatches(order, existing, paypalOrderId);

    if (existing.status === 'COMPLETED') {
      const captureId = extractCaptureId(existing);
      if (!captureId) {
        throw new Error('No se pudo confirmar la captura de PayPal');
      }
      return fulfillPaidOrderOrRefundPayPal(orderId, captureId);
    }

    if (existing.status === 'APPROVED') {
      return capturePayPalOrder(orderId, userId, paypalOrderId);
    }

    throw new Error('Pago aún en proceso');
  }

  async function releasePayPalPaymentForOrder(orderId: string): Promise<void> {
    if (!isPayPalConfigured()) return;

    const raw = await orders.getOrderById(orderId);
    if (!raw) return;

    const order = asOrderPaymentRecord(raw);
    const captureId = order.paypalCaptureId;
    const paypalOrderId = order.paypalOrderId;

    if (captureId) {
      await issuePayPalRefundOrMarkPending(orderId, captureId, 'order_canceled');
      return;
    }

    if (!paypalOrderId) return;

    try {
      const existing = await paypalGateway.getOrder(paypalOrderId);
      if (existing.status === 'APPROVED') {
        console.error(
          `[payments] Orden PayPal ${paypalOrderId} aprobada sin capturar; expirará automáticamente`,
        );
      }
    } catch (err) {
      console.error('[payments] No se pudo consultar orden PayPal %s:', paypalOrderId, err);
    }
  }

  async function retryPayPalRefundForOrder(
    orderId: string,
  ): Promise<'refunded' | 'pending' | 'skipped'> {
    const raw = await orders.getOrderById(orderId);
    if (!raw) return 'skipped';

    const order = asOrderPaymentRecord(raw);
    const captureId = order.paypalCaptureId;
    if (!captureId) return 'skipped';

    const reason =
      (raw as { refundPendingReason?: RefundPendingReason }).refundPendingReason ??
      'order_canceled';

    const outcome = await issuePayPalRefundOrMarkPending(orderId, captureId, reason);
    return outcome;
  }

  async function processPayPalCaptureCompleted(
    orderId: string,
    captureId: string,
    captureAmountValue?: string,
  ): Promise<void> {
    const raw = await orders.getOrderById(orderId);
    if (!raw) {
      console.warn('[payments] Webhook PayPal: pedido %s no encontrado', orderId);
      return;
    }

    const order = asOrderPaymentRecord(raw);
    const action = resolvePayPalCaptureWebhookAction(order, captureId);

    if (action === 'ignore') {
      return;
    }

    if (action === 'retry_refund') {
      const captureIdToUse = order.paypalCaptureId ?? captureId;
      const reason =
        (raw as { refundPendingReason?: RefundPendingReason }).refundPendingReason ??
        'order_canceled';
      await issuePayPalRefundOrMarkPending(orderId, captureIdToUse, reason);
      return;
    }

    if (action === 'refund_canceled') {
      await issuePayPalRefundOrMarkPending(orderId, captureId, 'order_canceled');
      console.error(
        '[payments] Pedido cancelado %s reembolsado (cobro concurrente PayPal)',
        orderId,
      );
      return;
    }

    try {
      assertWebhookCaptureAmount(order, captureAmountValue);
    } catch (err) {
      if (err instanceof PaymentValidationError) {
        console.warn('[payments] Webhook PayPal rechazado:', err.message);
        return;
      }
      throw err;
    }

    await fulfillPaidOrderOrRefundPayPal(orderId, captureId);
  }

  async function handlePayPalWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>,
  ) {
    const webhookId = process.env.PAYPAL_WEBHOOK_ID?.trim();
    if (!webhookId) {
      throw new Error('PAYPAL_WEBHOOK_ID no configurada');
    }

    const event = JSON.parse(rawBody.toString('utf8')) as {
      event_type?: string;
      resource?: {
        id?: string;
        custom_id?: string;
        invoice_id?: string;
        amount?: { value?: string };
      };
    };

    await paypalGateway.verifyWebhookSignature(headers, event, webhookId);

    if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
      const captureId = event.resource?.id;
      const orderId = event.resource?.custom_id ?? event.resource?.invoice_id;

      if (!captureId || !orderId) {
        console.warn('[payments] Webhook PayPal sin captureId u orderId');
        return { received: true };
      }

      try {
        await processPayPalCaptureCompleted(
          orderId,
          captureId,
          event.resource?.amount?.value,
        );
      } catch (err) {
        if (err instanceof PaymentValidationError) {
          console.warn('[payments] Webhook PayPal rechazado:', err.message);
          return { received: true };
        }
        console.warn('[payments] Webhook PayPal error:', err);
        return { received: true };
      }
    }

    return { received: true };
  }

  return {
    isPayPalConfigured,
    createPayPalOrder,
    capturePayPalOrder,
    reconcilePayPalOrder,
    releasePayPalPaymentForOrder,
    retryPayPalRefundForOrder,
    handlePayPalWebhook,
  };
}

export type PayPalPaymentUseCases = ReturnType<typeof createPayPalPaymentUseCases>;